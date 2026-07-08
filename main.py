from fastapi import FastAPI, HTTPException, UploadFile, File, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import sqlite3
import pandas as pd
import requests
import io
from datetime import datetime
import os

app = FastAPI()

# Important: Allow React frontend to access this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allows all origins for local testing
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ETLRequest(BaseModel):
    source_type: str  # 'csv' | 'api' | 'sqlite' | 'mysql'
    source_path: str = None
    query: str = None  # Required for sqlite / mysql
    mysql_host: str = None
    mysql_port: int = None
    mysql_user: str = None
    mysql_password: str = None
    mysql_database: str = None

def process_extracted_dataframe(df: pd.DataFrame, source_name: str) -> str:
    if df.empty:
        raise Exception("Extracted data is empty.")

    # Drop duplicate records
    df = df.drop_duplicates().copy()

    # Normalize column names to lowercase and strip spaces
    df.columns = [col.lower().strip() for col in df.columns]
    
    # Flexibly map alternative column names to required keys
    col_mappings = {
        'customer_name': ['customer_name', 'name', 'customer', 'username', 'client', 'supplier', 'employee_name', 'ename', 'first_name'],
        'purchase_amount': ['purchase_amount', 'amount', 'price', 'value', 'total', 'purchaseamount', 'salary', 'income'],
        'status': ['status', 'state', 'payment_status'],
        'order_date': ['order_date', 'date', 'created_at', 'timestamp', 'dob']
    }
    
    # Check if any original column maps to purchase_amount
    has_amount_column = False
    for col in df.columns:
        for alt in col_mappings['purchase_amount']:
            if alt in col:
                has_amount_column = True
                break
        if has_amount_column:
            break

    for standard_col, alternatives in col_mappings.items():
        if standard_col not in df.columns:
            matched = False
            # 1. First pass: check for exact matches
            for alt in alternatives:
                if alt in df.columns:
                    df[standard_col] = df[alt]
                    matched = True
                    break
            
            # 2. Second pass: check for substring matches (e.g., 'total_price' contains 'price' or 'total')
            if not matched:
                for col in df.columns:
                    for alt in alternatives:
                        if alt in col:
                            df[standard_col] = df[col]
                            matched = True
                            break
                    if matched:
                        break
    
    # Handle fallback for missing columns
    if 'id' not in df.columns:
        df['id'] = range(101, 101 + len(df))
    if 'customer_name' not in df.columns:
        df['customer_name'] = 'Unknown'
    if 'purchase_amount' not in df.columns:
        df['purchase_amount'] = 1.0  # Default to 1.0 for non-sales datasets so it is not filtered out
    if 'status' not in df.columns:
        df['status'] = 'completed'

    # 2. TRANSFORM & CLEAN DATA
    df['customer_name'] = df['customer_name'].fillna('Unknown').astype(str).str.title()
    
    # Clean currency symbols ($ , ₹) and commas from amount before parsing
    df['purchase_amount'] = df['purchase_amount'].astype(str).str.replace(r'[^\d\.]', '', regex=True)
    df['purchase_amount'] = pd.to_numeric(df['purchase_amount'], errors='coerce').fillna(1.0)
    
    # Standardize Date Format
    if 'order_date' in df.columns:
        df['order_date'] = pd.to_datetime(df['order_date'], errors='coerce').dt.strftime('%Y-%m-%d')
    else:
        df['order_date'] = datetime.now().strftime("%Y-%m-%d")

    # Keep records where amount is valid and greater than 0 (only if amount column was present)
    if has_amount_column:
        clean_df = df[df['purchase_amount'] > 0].copy()
    else:
        clean_df = df.copy()
    clean_df['processed_date'] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # Calculated Columns
    clean_df['tax_amount'] = clean_df['purchase_amount'] * 0.18
    clean_df['total_amount'] = clean_df['purchase_amount'] + clean_df['tax_amount']

    # Table Join (Merge with a status reference table)
    status_ref = pd.DataFrame({
        'status': ['completed', 'failed', 'pending'],
        'status_code': [1, 0, 2]
    })
    clean_df = pd.merge(clean_df, status_ref, on='status', how='left')
    clean_df['status_code'] = clean_df['status_code'].fillna(-1).astype(int)

    # Retain only standard ETL columns so that original untransformed columns are dropped
    standard_columns = ['id', 'customer_name', 'purchase_amount', 'tax_amount', 'total_amount', 'status', 'status_code', 'order_date', 'processed_date']
    clean_df = clean_df[[col for col in standard_columns if col in clean_df.columns]]

    # 3. LOAD
    # Convert complex object columns (like dict or list) to string representation for SQLite compatibility
    import json
    for col in clean_df.columns:
        if clean_df[col].dtype == 'object':
            clean_df[col] = clean_df[col].apply(
                lambda x: json.dumps(x) if isinstance(x, (dict, list)) else (str(x) if pd.notnull(x) else None)
            )

    conn = sqlite3.connect('enterprise_data.db')
    clean_df.to_sql('sales_data', conn, if_exists='replace', index=False)
    
    # Save source name to etl_metadata table
    cursor = conn.cursor()
    cursor.execute("CREATE TABLE IF NOT EXISTS etl_metadata (key TEXT UNIQUE, value TEXT)")
    cursor.execute("INSERT OR REPLACE INTO etl_metadata (key, value) VALUES ('source_name', ?)", (source_name,))
    conn.commit()
    conn.close()

    return f"Successfully extracted and processed {len(clean_df)} records."

@app.get("/api/dashboard-data")
def get_dashboard_data():
    try:
        conn = sqlite3.connect('enterprise_data.db')
        cursor = conn.cursor()
        
        # Check if sales_data table exists (failsafe for fresh deployments)
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='sales_data'")
        if not cursor.fetchone():
            conn.close()
            return Response(
                content='{"status": "success", "data": [], "source_name": "sales_data Table"}',
                media_type="application/json"
            )
            
        df = pd.read_sql_query("SELECT * FROM sales_data", conn)
        
        # Get source name from metadata
        source_name = "sales_data Table"
        try:
            cursor.execute("SELECT value FROM etl_metadata WHERE key = 'source_name'")
            row = cursor.fetchone()
            if row:
                source_name = row[0]
        except Exception:
            pass
        conn.close()
        
        # Natively serialize NaN, NaT, Inf, and -Inf to valid JSON nulls
        json_data = df.to_json(orient="records", date_format="iso")
        
        return Response(
            content=f'{{"status": "success", "data": {json_data}, "source_name": "{source_name}"}}',
            media_type="application/json"
        )
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/api/run-etl")
def run_dynamic_etl(req: ETLRequest):
    try:
        # 1. EXTRACT
        if req.source_type == 'csv':
            try:
                df = pd.read_csv(req.source_path, sep=None, engine='python', encoding='utf-8')
            except Exception:
                df = pd.read_csv(req.source_path, sep=None, engine='python', encoding='latin1')
            source_name = os.path.basename(req.source_path)
        elif req.source_type == 'api':
            url = req.source_path.strip()
            if not url.startswith(('http://', 'https://')):
                url = 'https://' + url
            res = requests.get(url)
            res.raise_for_status()
            data = res.json()
            
            # Format handling for common JSON responses
            if isinstance(data, dict):
                for key in ['data', 'results', 'records', 'items']:
                    if key in data and isinstance(data[key], list):
                        data = data[key]
                        break
            if not isinstance(data, list):
                data = [data]
            df = pd.DataFrame(data)
            source_name = f"API ({req.source_path})"
        elif req.source_type == 'sqlite':
            if not req.query:
                raise HTTPException(status_code=400, detail="Query is required for SQLite source")
            db_path = os.path.abspath(req.source_path)
            if not os.path.exists(db_path):
                raise HTTPException(status_code=400, detail=f"Database file not found: {db_path}")
            conn = sqlite3.connect(db_path)
            df = pd.read_sql_query(req.query, conn)
            conn.close()
            source_name = f"SQL ({os.path.basename(req.source_path)})"
        elif req.source_type == 'mysql':
            if not req.query:
                raise HTTPException(status_code=400, detail="Query is required for MySQL source")
            import pymysql
            port = req.mysql_port if req.mysql_port else 3306
            conn = pymysql.connect(
                host=req.mysql_host or 'localhost',
                port=port,
                user=req.mysql_user or 'root',
                password=req.mysql_password or '',
                database=req.mysql_database
            )
            df = pd.read_sql_query(req.query, conn)
            conn.close()
            source_name = f"MySQL ({req.mysql_database or 'default'})"
        else:
            raise HTTPException(status_code=400, detail=f"Unsupported source type: {req.source_type}")

        message = process_extracted_dataframe(df, source_name)
        return {"status": "success", "message": message}
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/api/run-etl-file")
def run_etl_file(file: UploadFile = File(...)):
    try:
        contents = file.file.read()
        try:
            df = pd.read_csv(io.BytesIO(contents), sep=None, engine='python', encoding='utf-8')
        except Exception:
            df = pd.read_csv(io.BytesIO(contents), sep=None, engine='python', encoding='latin1')
        message = process_extracted_dataframe(df, file.filename)
        return {"status": "success", "message": message}
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/api/clear-data")
def clear_data():
    try:
        conn = sqlite3.connect('enterprise_data.db')
        cursor = conn.cursor()
        # Drop and recreate empty table
        cursor.execute("DROP TABLE IF EXISTS sales_data")
        cursor.execute("CREATE TABLE sales_data (id INTEGER, customer_name TEXT, purchase_amount REAL, tax_amount REAL, total_amount REAL, status TEXT, status_code INTEGER, order_date TEXT, processed_date TEXT)")
        # Reset source name in etl_metadata
        cursor.execute("CREATE TABLE IF NOT EXISTS etl_metadata (key TEXT UNIQUE, value TEXT)")
        cursor.execute("INSERT OR REPLACE INTO etl_metadata (key, value) VALUES ('source_name', 'sales_data Table')")
        conn.commit()
        conn.close()
        return {"status": "success", "message": "Successfully cleared all database records."}
    except Exception as e:
        return {"status": "error", "message": str(e)}