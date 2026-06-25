import pandas as pd
import sqlite3
import logging
import requests
import os
from datetime import datetime

# Setup logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

def run_pipeline(source_type="static"):
    logging.info(f"Starting ETL Pipeline with source type: {source_type}...")
    
    df = None
    
    if source_type == 'api':
        # EXTRACT: REST API Ingestion
        try:
            logging.info("Fetching data from REST API...")
            response = requests.get("https://jsonplaceholder.typicode.com/users", timeout=10)
            response.raise_for_status()
            users = response.json()
            
            # Map fields to ETL schema
            raw_data = {
                'id': [u['id'] + 200 for u in users],
                'customer_name': [u['name'] for u in users],
                'purchase_amount': [len(u['email']) * 120 for u in users],
                'status': ['completed' if u['id'] % 4 != 0 else 'failed' for u in users]
            }
            df = pd.DataFrame(raw_data)
            logging.info(f"Extracted {len(df)} rows from API.")
        except Exception as e:
            logging.error(f"Failed to fetch from API: {e}")
            raise e
            
    elif source_type == 'flat_file':
        # EXTRACT: CSV Flat File Ingestion
        csv_path = 'source_sales.csv'
        if not os.path.exists(csv_path):
            logging.info(f"{csv_path} not found. Creating a mock CSV file with sample data...")
            mock_csv_data = {
                'id': [301, 302, 303, 304, 305],
                'customer_name': ['Aarav Patel', 'Neha Sharma', 'Rohit Gupta', None, 'Sneha Reddy'],
                'purchase_amount': [1200, 450, -100, 2200, 1850],
                'status': ['completed', 'completed', 'failed', 'completed', 'completed']
            }
            pd.DataFrame(mock_csv_data).to_csv(csv_path, index=False)
            
        try:
            logging.info(f"Reading data from CSV: {csv_path}")
            df = pd.read_csv(csv_path)
            logging.info(f"Extracted {len(df)} rows from CSV.")
        except Exception as e:
            logging.error(f"Failed to read CSV: {e}")
            raise e
            
    elif source_type == 'sql':
        # EXTRACT: SQL Database Ingestion
        db_path = 'source_data.db'
        conn_src = sqlite3.connect(db_path)
        cursor = conn_src.cursor()
        
        # Create and populate source table if missing
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='external_sales'")
        if not cursor.fetchone():
            logging.info("Source SQL table 'external_sales' not found. Creating and populating it...")
            cursor.execute("""
                CREATE TABLE external_sales (
                    id INTEGER,
                    customer_name TEXT,
                    purchase_amount REAL,
                    status TEXT
                )
            """)
            cursor.executemany("""
                INSERT INTO external_sales (id, customer_name, purchase_amount, status)
                VALUES (?, ?, ?, ?)
            """, [
                (401, 'Karan Johar', 8500, 'completed'),
                (402, 'Alia Bhatt', 9200, 'completed'),
                (403, 'Varun Dhawan', -200, 'failed'),
                (404, 'Siddharth Malhotra', 6100, 'completed')
            ])
            conn_src.commit()
            
        try:
            logging.info(f"Reading data from source database: {db_path}")
            df = pd.read_sql_query("SELECT * FROM external_sales", conn_src)
            logging.info(f"Extracted {len(df)} rows from source SQL database.")
        except Exception as e:
            logging.error(f"Failed to read SQL database: {e}")
            raise e
        finally:
            conn_src.close()
            
    else:
        # Default: Static mock data
        logging.info("Extracting default static data...")
        raw_data = {
            'id': [101, 102, 103, 104, 105],
            'customer_name': ['amit sharma', 'RAHUL VERMA', None, 'Priya Singh', 'vikas'],
            'purchase_amount': [500, 1500, 200, -50, 3000],
            'status': ['completed', 'completed', 'failed', 'completed', 'completed']
        }
        df = pd.DataFrame(raw_data)
        logging.info(f"Extracted {len(df)} rows.")

    # 2. TRANSFORM: Clean the data
    if df is not None:
        # Fill missing names and convert to Title Case
        df['customer_name'] = df['customer_name'].fillna('Unknown').astype(str).str.title()
        # Remove negative/invalid amounts
        clean_df = df[df['purchase_amount'] > 0].copy()
        # Add a timestamp column
        clean_df['processed_date'] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        logging.info(f"Transformed data. {len(clean_df)} valid rows remaining.")
        
        # 3. LOAD: Save to a local SQLite database
        conn = sqlite3.connect('enterprise_data.db')
        clean_df.to_sql('sales_data', conn, if_exists='replace', index=False)
        conn.close()
        logging.info("Data successfully loaded into enterprise_data.db")
        return len(clean_df)
    else:
        logging.warning("No data was extracted.")
        return 0

if __name__ == "__main__":
    import sys
    src = sys.argv[1] if len(sys.argv) > 1 else "static"
    run_pipeline(src)