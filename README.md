# Interactive ETL Pipeline Dashboard

A modern, real-time ETL (Extract, Transform, Load) Pipeline Dashboard built with a responsive React frontend and a powerful Python FastAPI backend. It allows users to extract data from multiple sources (Local CSV files, REST APIs, and MySQL Databases), perform automatic cleaning and transformation, and load the cleaned records into a target database for dynamic visualization.

---

## 🚀 Key Features

*   **Multi-Source Data Extraction**: 
    *   **CSV / File**: Supports direct local CSV file uploads (drag-and-drop zone) or server paths.
    *   **REST API**: Extracts JSON data from public or private API endpoints.
    *   **MySQL DB**: Connects to any MySQL database, allowing custom SQL query execution.
*   **Intelligent Data Transformation & Cleaning**:
    *   Automatically maps and normalizes column headers (e.g., handles alternative names for customer names, amounts, and statuses).
    *   Cleans currency symbols, formatting irregularities, and commas.
    *   Robust nested JSON serialization to handle complex API structures without database write errors.
    *   Automatically flags or filters out invalid records while keeping valid entries.
*   **Immersive Pipeline Execution**:
    *   Triggering the pipeline displays an immersive full-screen video player showcasing pipeline operations while processing runs in the background.
*   **Dynamic Dashboard**:
    *   Dynamically builds table columns and formats cells based on the extracted dataset.
    *   Complete pagination and real-time statistics (KPI cards for Active Streams, Clean Rows, and Filtered Anomalies).
    *   Download option to export the transformed data as a clean CSV file.
    *   One-click "Clear Data" to reset the database and file upload states.

---

## 🛠️ Tech Stack

### Frontend
*   **React** (Vite)
*   **Tailwind CSS** (v4)
*   **Framer Motion** (for smooth 3D hover cards, loaders, and transitions)
*   **Lucide React** (for icons)

### Backend
*   **FastAPI** (Python web framework)
*   **Pandas** (for high-performance data manipulation, cleaning, and SQL loading)
*   **PyMySQL & SQLAlchemy** (for MySQL connectivity)
*   **Uvicorn** (ASGI web server)

### Target Storage
*   **SQLite** (acts as the central storage for cleaned data (`enterprise_data.db`))

---

## 📥 Installation & Setup

### 1. Prerequisites
Make sure you have the following installed on your system:
*   [Node.js](https://nodejs.org/) (v18+)
*   [Python 3.11+](https://www.python.org/)

---

### 2. Backend Setup
1. Open your terminal in the project directory.
2. Install the required Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Start the FastAPI backend server:
   ```bash
   python -m uvicorn main:app --reload --port 8000
   ```
   *The backend will be live at `http://127.0.0.1:8000`.*

---

### 3. Frontend Setup
1. Open a new terminal in the project directory.
2. Install the frontend dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   *The dashboard will be live at `http://localhost:5173/`.*

---

## 📂 Project Structure

```text
├── src/
│   ├── App.jsx          # Main dashboard UI with pipeline forms, KPIs, and data tables
│   ├── main.jsx         # React application entrypoint
│   └── index.css        # Custom styles and Tailwind setup
├── public/
│   └── video.mp4        # Background video played during pipeline execution
├── main.py              # FastAPI backend endpoints and ETL core logic
├── ETL_Pipeline.py      # Standard standalone pipeline scripts
├── requirements.txt     # Python backend dependencies
├── package.json         # Frontend Node dependencies
└── README.md            # Project documentation
```

---

## 📖 How to Use

1. **Upload a CSV File**: Click on the **CSV / File** tab, drag and drop or click to select your `.csv` file, and hit **Run ETL Pipeline**.
2. **Fetch from REST API**: Select the **REST API** tab, enter a valid URL (e.g., `https://jsonplaceholder.typicode.com/users`), and click **Run ETL Pipeline**.
3. **Fetch from MySQL**: Go to the **MySQL DB** tab, fill in your connection details (Host, Port, User, Password, Database Name, and Select Query), and hit **Run ETL Pipeline**.
4. **View & Export**: Once the video completes and the pipeline runs successfully, the dashboard automatically syncs, displaying your cleaned data. You can download this clean dataset anytime by clicking **Download Clean CSV**.
5. **Clear States**: Click **Clear Data** to delete the records from the target database and reset the file upload status.
