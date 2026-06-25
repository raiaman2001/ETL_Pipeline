import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Database, Activity, CheckCircle, AlertTriangle, RefreshCw, FileSpreadsheet, Globe, Server, Play, Upload, HelpCircle, Download, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';

function App() {
  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 25;

  // ETL Form States
  const [sourceType, setSourceType] = useState('csv'); // 'csv' | 'api' | 'mysql'
  const [csvMode, setCsvMode] = useState('upload'); // 'upload' | 'path'
  const [selectedFile, setSelectedFile] = useState(null);
  const [sourcePath, setSourcePath] = useState('sample_data.csv');
  const [query, setQuery] = useState('SELECT * FROM sales_data');
  
  // MySQL Specific States
  const [mysqlHost, setMysqlHost] = useState('localhost');
  const [mysqlPort, setMysqlPort] = useState(3306);
  const [mysqlUser, setMysqlUser] = useState('root');
  const [mysqlPassword, setMysqlPassword] = useState('');
  const [mysqlDatabase, setMysqlDatabase] = useState('');
  
  // Active Source Name State
  const [activeSourceName, setActiveSourceName] = useState(() => {
    return localStorage.getItem('activeSourceName') || 'enterprise_data.db';
  });

  const updateActiveSource = (name) => {
    setActiveSourceName(name);
    localStorage.setItem('activeSourceName', name);
  };
  
  // States to coordinate video playback and ETL API completion
  const [backendFinished, setBackendFinished] = useState(false);
  const [pendingResult, setPendingResult] = useState(null);
  
  const [etlLoading, setEtlLoading] = useState(false);
  const [etlMessage, setEtlMessage] = useState(null);

  const fileInputRef = useRef(null);

  // Default Presets
  const presets = {
    csv: {
      path: 'sample_data.csv',
      label: 'Local Sample CSV'
    },
    api: {
      path: 'https://jsonplaceholder.typicode.com/users',
      label: 'Public JSON API (10 Users)'
    },
    mysql: {
      query: 'SELECT * FROM sales_data',
      label: 'MySQL Database'
    }
  };

  const applyPreset = (type) => {
    setSourceType(type);
    if (type === 'csv') {
      setCsvMode('upload');
      setSelectedFile(null);
      setSourcePath(presets.csv.path);
    } else if (type === 'mysql') {
      setQuery(presets.mysql.query);
      setMysqlHost('localhost');
      setMysqlPort(3306);
      setMysqlUser('root');
      setMysqlPassword('');
      setMysqlDatabase('');
    } else {
      setSourcePath(presets[type].path);
      if (presets[type].query) {
        setQuery(presets[type].query);
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setEtlMessage(null);
    }
  };

  const triggerUploadZoneClick = () => {
    fileInputRef.current?.click();
  };

  const fetchETLData = () => {
    setLoading(true);
    setError(null);
    fetch(`${API_BASE_URL}/api/dashboard-data`)
      .then(res => {
        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }
        return res.json();
      })
      .then(resData => {
        if (resData.status === 'success') {
          const mapped = resData.data.map(item => ({
            ...item,
            id: item.id,
            name: item.customer_name,
            amount: item.purchase_amount,
            status: item.status ? item.status.charAt(0).toUpperCase() + item.status.slice(1) : 'Unknown',
            date: item.processed_date
          }));
          setData(mapped);
          setCurrentPage(1);
        } else {
          throw new Error(resData.message || 'Unknown backend error');
        }
        setLoading(false);
      })
      .catch(err => {
        console.error("Error fetching ETL dashboard data:", err);
        setError(err.message || 'Failed to fetch dashboard data. Make sure the FastAPI backend is running.');
        setLoading(false);
      });
  };

  const triggerETL = (e) => {
    e.preventDefault();
    setEtlLoading(true);
    setBackendFinished(false);
    setPendingResult(null);
    setEtlMessage(null);
    setError(null);

    // REST API URL Validation
    if (sourceType === 'api') {
      const url = (sourcePath || '').trim();
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        setEtlMessage({ 
          type: 'error', 
          text: 'Invalid URL. REST API URL must start with http:// or https:// (e.g., https://jsonplaceholder.typicode.com/users)' 
        });
        setEtlLoading(false);
        return;
      }
    }

    // If uploading a file directly
    if (sourceType === 'csv' && csvMode === 'upload') {
      if (!selectedFile) {
        setEtlMessage({ type: 'error', text: 'Please select a CSV file to upload.' });
        setEtlLoading(false);
        return;
      }

      const formData = new FormData();
      formData.append('file', selectedFile);

      fetch(`${API_BASE_URL}/api/run-etl-file`, {
        method: 'POST',
        body: formData
      })
        .then(res => res.json())
        .then(resData => {
          setPendingResult({ resData, sourceName: selectedFile.name });
          setBackendFinished(true);
        })
        .catch(err => {
          setPendingResult({ resData: { status: 'error', message: 'Connection failed. Make sure backend is running.' } });
          setBackendFinished(true);
        });
      return;
    }

    // Otherwise use standard path/URL parameters
    const payload = {
      source_type: sourceType,
      source_path: sourcePath,
      ...(sourceType === 'mysql' && {
        query,
        mysql_host: mysqlHost,
        mysql_port: parseInt(mysqlPort) || 3306,
        mysql_user: mysqlUser,
        mysql_password: mysqlPassword,
        mysql_database: mysqlDatabase
      })
    };

    fetch(`${API_BASE_URL}/api/run-etl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(res => res.json())
      .then(resData => {
        const basename = sourcePath.split(/[\\/]/).pop() || sourcePath;
        setPendingResult({ resData, sourceName: basename });
        setBackendFinished(true);
      })
      .catch(err => {
        setPendingResult({ resData: { status: 'error', message: 'Connection failed. Make sure backend is running.' } });
        setBackendFinished(true);
      });
  };

  const downloadCSV = () => {
    if (data.length === 0) return;
    
    // Get all keys returned from the database, excluding custom UI helpers
    const keys = Object.keys(data[0]).filter(key => !['name', 'amount', 'date'].includes(key));
    
    // Map keys to pretty headers where applicable
    const headerLabels = keys.map(key => {
      if (key === 'id') return 'Record ID';
      if (key === 'customer_name') return 'Entity Name';
      if (key === 'purchase_amount') return 'Purchase Amount (INR)';
      if (key === 'status') return 'Status';
      if (key === 'processed_date') return 'Processed Date';
      // Capitalize other original columns (e.g. quantity -> QUANTITY)
      return key.toUpperCase();
    });

    const csvRows = [
      headerLabels.join(','),
      ...data.map(row => keys.map(key => {
        const val = row[key] === null || row[key] === undefined ? '' : row[key];
        return `"${String(val).replace(/"/g, '""')}"`;
      }).join(','))
    ];
    
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `cleaned_etl_data_${new Date().toISOString().slice(0, 10)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClearData = () => {
    if (window.confirm("Are you sure you want to clear all data from the database?")) {
      setLoading(true);
      setError(null);
      fetch(`${API_BASE_URL}/api/clear-data`, {
        method: 'POST'
      })
        .then(res => res.json())
        .then(resData => {
          if (resData.status === 'success') {
            setData([]);
            setCurrentPage(1);
            updateActiveSource('enterprise_data.db');
            setSelectedFile(null);
            if (fileInputRef.current) {
              fileInputRef.current.value = "";
            }
            setEtlMessage({ type: 'success', text: resData.message });
          } else {
            setError(resData.message || 'Failed to clear data.');
          }
          setLoading(false);
        })
        .catch(err => {
          console.error("Error clearing database:", err);
          setError("Failed to connect to backend server.");
          setLoading(false);
        });
    }
  };

  useEffect(() => {
    fetchETLData();
  }, []);

  const hover3DEffect = {
    scale: 1.01,
    rotateX: 1,
    rotateY: -1,
    boxShadow: "0px 15px 30px rgba(0, 255, 255, 0.15)",
    transition: { type: "spring", stiffness: 300 }
  };

  const activeStreams = data.length > 0 ? 1 : 0;
  const rowsProcessed = data.length;
  const anomaliesDetected = data.filter(item => item.status.toLowerCase() === 'failed').length;

  return (
    <div className="min-h-screen bg-[#0f172a] text-white p-8 overflow-y-auto relative font-sans">
      
      {/* Video Loading Modal */}
      <AnimatePresence>
        {etlLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 select-none"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-slate-900 border border-cyan-500/30 rounded-2xl max-w-4xl w-full max-h-[90vh] shadow-2xl overflow-hidden flex flex-col relative"
            >
              {/* Decorative glow behind modal content */}
              <div className="absolute -top-10 -left-10 w-40 h-40 bg-cyan-500/10 rounded-full filter blur-3xl pointer-events-none"></div>

              {/* Modal Header */}
              <div className="p-4 border-b border-white/10 bg-slate-950/50 flex items-center gap-3 relative z-10 shrink-0">
                <RefreshCw size={20} className="animate-spin text-cyan-400 shrink-0" />
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-cyan-300">
                    Executing Pipeline & Processing Streams...
                  </h3>
                  <p className="text-xs text-gray-400">Please wait while the ETL pipeline completes execution</p>
                </div>
              </div>

              {/* Video Player */}
              <div className="relative bg-black aspect-video w-full max-h-[45vh] sm:max-h-[55vh] overflow-hidden flex items-center justify-center border-b border-white/5 grow">
                <video
                  src="/video.mp4"
                  autoPlay
                  muted
                  playsInline
                  loop={!backendFinished}
                  onEnded={() => {
                    // Only exit if the backend is actually done
                    if (backendFinished) {
                      setEtlLoading(false);
                      if (pendingResult) {
                        const { resData, sourceName } = pendingResult;
                        if (resData.status === 'success') {
                          setEtlMessage({ type: 'success', text: resData.message });
                          if (sourceName) {
                            updateActiveSource(sourceName);
                          }
                          fetchETLData();
                        } else {
                          setEtlMessage({ type: 'error', text: resData.message });
                        }
                      }
                    }
                  }}
                  className="w-full h-full object-contain z-0"
                />
              </div>

              {/* Modal Footer (Info & Progress Bar) */}
              <div className="p-4 sm:p-5 bg-slate-950/50 font-mono text-xs sm:text-sm relative z-10 shrink-0">
                <p className="text-gray-300">Standardizing schema structures, mapping columns and cleaning records in background.</p>
                <div className="w-full bg-white/10 rounded-full h-1.5 mt-3 overflow-hidden">
                  <motion.div 
                    initial={{ x: "-100%" }}
                    animate={{ x: "100%" }}
                    transition={{ repeat: Infinity, duration: 1.8, ease: "linear" }}
                    className="w-1/3 bg-gradient-to-r from-cyan-400 to-purple-500 h-full shadow-[0_0_10px_rgba(6,182,212,0.8)]"
                  />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Background Orbs */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-purple-600 rounded-full mix-blend-screen filter blur-[120px] opacity-25 pointer-events-none animate-pulse"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-cyan-600 rounded-full mix-blend-screen filter blur-[120px] opacity-25 pointer-events-none animate-pulse delay-1000"></div>

      <div className="max-w-6xl mx-auto relative z-10">
        
        {/* Header */}
        <motion.div 
          initial={{ opacity: 0, y: -30 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-10"
        >
          <div>
            <h1 className="text-4xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-purple-500 flex items-center gap-3">
              <Database size={40} className="text-cyan-400" />
              ETL Pipeline
            </h1>
            <p className="text-gray-400 mt-1">Extract from SQL, APIs, or Files & Transform Instantly</p>
          </div>
          
          <motion.button 
            whileHover={{ scale: 1.05, boxShadow: "0 0 15px rgba(6, 182, 212, 0.5)" }}
            whileTap={{ scale: 0.95 }}
            onClick={fetchETLData}
            className="flex items-center gap-2 px-5 py-2.5 bg-cyan-500/20 border border-cyan-400/40 rounded-xl text-cyan-300 font-semibold backdrop-blur-md transition-all cursor-pointer text-sm"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Sync Dashboard
          </motion.button>
        </motion.div>

        {/* Dynamic Source Setup Panel */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-6 mb-10 shadow-2xl"
        >
          <h2 className="text-xl font-bold tracking-wide flex items-center gap-2 mb-6 text-cyan-300">
            <Server size={22} />
            ETL Extraction & Pipeline Configuration
          </h2>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Form Section */}
            <div className="lg:col-span-2 space-y-4">
              
              {/* Outer tabs */}
              <div className="flex gap-2 p-1 bg-white/5 border border-white/10 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => applyPreset('csv')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${sourceType === 'csv' ? 'bg-cyan-500 text-slate-900 shadow-lg' : 'text-gray-400 hover:text-white'}`}
                >
                  <FileSpreadsheet size={16} />
                  CSV / File
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('api')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${sourceType === 'api' ? 'bg-cyan-500 text-slate-900 shadow-lg' : 'text-gray-400 hover:text-white'}`}
                >
                  <Globe size={16} />
                  REST API
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('mysql')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${sourceType === 'mysql' ? 'bg-cyan-500 text-slate-900 shadow-lg' : 'text-gray-400 hover:text-white'}`}
                >
                  <Database size={16} />
                  MySQL DB
                </button>
              </div>

              {/* Sub-modes for CSV */}
              {sourceType === 'csv' && (
                <div className="flex gap-4 text-xs font-semibold border-b border-white/5 pb-2">
                  <button
                    type="button"
                    onClick={() => setCsvMode('upload')}
                    className={`pb-1 border-b-2 cursor-pointer ${csvMode === 'upload' ? 'text-cyan-400 border-cyan-400' : 'text-gray-400 border-transparent hover:text-white'}`}
                  >
                    Direct File Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => setCsvMode('path')}
                    className={`pb-1 border-b-2 cursor-pointer ${csvMode === 'path' ? 'text-cyan-400 border-cyan-400' : 'text-gray-400 border-transparent hover:text-white'}`}
                  >
                    Server Path / Web URL
                  </button>
                </div>
              )}

              {/* Dynamic Inputs */}
              <form onSubmit={triggerETL} className="space-y-4">
                
                {/* 1. CSV DIRECT UPLOAD MODE */}
                {sourceType === 'csv' && csvMode === 'upload' && (
                  <div className="space-y-2">
                    <label className="text-xs text-gray-400 uppercase tracking-wider font-semibold block">Select Local CSV File</label>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      className="hidden"
                      accept=".csv"
                    />
                    <div 
                      onClick={triggerUploadZoneClick}
                      className="border-2 border-dashed border-white/15 hover:border-cyan-400/50 bg-slate-900/40 hover:bg-slate-900/60 rounded-xl p-8 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all text-center"
                    >
                      <Upload size={36} className={selectedFile ? "text-green-400" : "text-cyan-400"} />
                      {selectedFile ? (
                        <div>
                          <p className="text-sm font-semibold text-green-300">{selectedFile.name}</p>
                          <p className="text-xs text-gray-500">{(selectedFile.size / 1024).toFixed(2)} KB - Click to replace</p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-sm font-semibold text-gray-300">Click to select or upload a CSV file</p>
                          <p className="text-xs text-gray-500">Supports .csv flat files with sales data</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. PATH / ENDPOINT MODE (CSV Path, REST API) */}
                {!(sourceType === 'csv' && csvMode === 'upload') && sourceType !== 'mysql' && (
                  <div className="space-y-2">
                    <label className="text-xs text-gray-400 uppercase tracking-wider font-semibold block">
                      {sourceType === 'csv' && 'CSV File Path or Public URL'}
                      {sourceType === 'api' && 'REST API Endpoint URL (JSON)'}
                    </label>
                    <input
                      type="text"
                      value={sourcePath}
                      onChange={(e) => setSourcePath(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-900/60 border border-white/10 rounded-xl text-white font-mono text-sm focus:outline-none focus:border-cyan-400 transition-colors"
                      placeholder={sourceType === 'csv' ? 'sample_data.csv' : 'https://api.example.com/data'}
                      required
                    />
                  </div>
                )}

                {/* MySQL Configuration Fields */}
                {sourceType === 'mysql' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-xs text-gray-400 uppercase tracking-wider font-semibold block">MySQL Host</label>
                        <input
                          type="text"
                          value={mysqlHost}
                          onChange={(e) => setMysqlHost(e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-900/60 border border-white/10 rounded-xl text-white font-mono text-sm focus:outline-none focus:border-cyan-400 transition-colors"
                          placeholder="localhost"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs text-gray-400 uppercase tracking-wider font-semibold block">MySQL Port</label>
                        <input
                          type="number"
                          value={mysqlPort}
                          onChange={(e) => setMysqlPort(e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-900/60 border border-white/10 rounded-xl text-white font-mono text-sm focus:outline-none focus:border-cyan-400 transition-colors"
                          placeholder="3306"
                          required
                        />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-xs text-gray-400 uppercase tracking-wider font-semibold block">Username</label>
                        <input
                          type="text"
                          value={mysqlUser}
                          onChange={(e) => setMysqlUser(e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-900/60 border border-white/10 rounded-xl text-white font-mono text-sm focus:outline-none focus:border-cyan-400 transition-colors"
                          placeholder="root"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs text-gray-400 uppercase tracking-wider font-semibold block">Password</label>
                        <input
                          type="password"
                          value={mysqlPassword}
                          onChange={(e) => setMysqlPassword(e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-900/60 border border-white/10 rounded-xl text-white font-mono text-sm focus:outline-none focus:border-cyan-400 transition-colors"
                          placeholder="••••••••"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs text-gray-400 uppercase tracking-wider font-semibold block">Database Name</label>
                      <input
                        type="text"
                        value={mysqlDatabase}
                        onChange={(e) => setMysqlDatabase(e.target.value)}
                        className="w-full px-4 py-2.5 bg-slate-900/60 border border-white/10 rounded-xl text-white font-mono text-sm focus:outline-none focus:border-cyan-400 transition-colors"
                        placeholder="my_database"
                        required
                      />
                    </div>
                  </div>
                )}

                {/* 3. MYSQL QUERY INPUT */}
                {sourceType === 'mysql' && (
                  <div className="space-y-2">
                    <label className="text-xs text-gray-400 uppercase tracking-wider font-semibold block">SQL Select Query</label>
                    <textarea
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-900/60 border border-white/10 rounded-xl text-white font-mono text-sm focus:outline-none focus:border-cyan-400 transition-colors h-20"
                      placeholder="SELECT * FROM table"
                      required
                    />
                  </div>
                )}

                <div className="flex items-center gap-4 pt-2">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={etlLoading}
                    type="submit"
                    className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-400 to-purple-500 hover:from-cyan-300 hover:to-purple-400 text-slate-950 font-bold rounded-xl shadow-lg shadow-cyan-500/20 cursor-pointer disabled:opacity-50 text-sm"
                  >
                    {etlLoading ? (
                      <RefreshCw size={16} className="animate-spin" />
                    ) : (
                      <Play size={16} />
                    )}
                    Run ETL Pipeline
                  </motion.button>

                  {/* Quick Presets Pills */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => applyPreset('csv')}
                      className="text-xs px-3 py-1.5 rounded-full border border-white/10 bg-white/5 text-gray-400 hover:text-white hover:border-cyan-400/50 transition-colors cursor-pointer"
                    >
                      Use CSV Preset
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('mysql')}
                      className="text-xs px-3 py-1.5 rounded-full border border-white/10 bg-white/5 text-gray-400 hover:text-white hover:border-cyan-400/50 transition-colors cursor-pointer"
                    >
                      Use MySQL Preset
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Status Feedback Board */}
            <div className="bg-slate-900/40 border border-white/5 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <h3 className="text-xs uppercase tracking-wider text-gray-400 font-semibold mb-3">Pipeline Status Output</h3>
                <AnimatePresence mode="wait">
                  {etlLoading ? (
                    <motion.div 
                      key="loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="text-sm text-cyan-300 flex items-center gap-2"
                    >
                      <RefreshCw size={16} className="animate-spin text-cyan-400" />
                      Running Extraction & Cleaning...
                    </motion.div>
                  ) : etlMessage ? (
                    <motion.div 
                      key="message"
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`text-sm p-3 rounded-lg flex items-start gap-2 ${etlMessage.type === 'success' ? 'bg-green-500/10 text-green-300 border border-green-500/20' : 'bg-rose-500/10 text-rose-300 border border-rose-500/20'}`}
                    >
                      {etlMessage.type === 'success' ? <CheckCircle size={16} className="shrink-0 text-green-400 mt-0.5" /> : <AlertTriangle size={16} className="shrink-0 text-rose-400 mt-0.5" />}
                      <span>{etlMessage.text}</span>
                    </motion.div>
                  ) : (
                    <motion.div key="idle" className="text-sm text-gray-500">
                      Pipeline idle. Configure source above and click "Run ETL Pipeline".
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="mt-4 pt-4 border-t border-white/5 text-xs text-gray-500">
                <span className="font-semibold text-gray-400">Rules applied:</span> Removes invalid/negative amounts, normalizes entity names, structures target keys.
              </div>
            </div>
          </div>
        </motion.div>

        {/* 3D Glassmorphism KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          <KpiCard title="Active Streams" value={activeStreams} icon={<Activity className="text-cyan-400" />} delay={0.1} />
          <KpiCard title="Clean Rows Loaded" value={rowsProcessed} icon={<CheckCircle className="text-green-400" />} delay={0.2} />
          <KpiCard title="Anomalies Filtered" value={anomaliesDetected} icon={<AlertTriangle className="text-rose-400" />} delay={0.3} />
        </div>

        {/* Error notification if backend is offline */}
        {error && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mb-8 p-4 bg-rose-500/20 border border-rose-500/40 rounded-xl text-rose-300 text-sm flex items-center gap-3"
          >
            <AlertTriangle className="text-rose-400 shrink-0" size={20} />
            <div>
              <p className="font-semibold">Backend Connection Issue</p>
              <p className="opacity-90">{error}</p>
            </div>
          </motion.div>
        )}

        {/* Data Table */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.4 }}
          whileHover={hover3DEffect}
          className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="p-6 border-b border-white/10 bg-white/5 flex justify-between items-center flex-wrap gap-4">
            <h2 className="text-xl font-semibold tracking-wide flex items-center gap-2">
               Cleaned Database Records ({activeSourceName})
            </h2>
            {data.length > 0 && (
              <div className="flex gap-3">
                <motion.button
                  whileHover={{ scale: 1.05, backgroundColor: "rgba(34, 197, 94, 0.2)" }}
                  whileTap={{ scale: 0.95 }}
                  onClick={downloadCSV}
                  className="flex items-center gap-2 px-4 py-2 bg-green-500/20 border border-green-500/40 rounded-xl text-green-300 font-semibold cursor-pointer text-xs transition-all"
                >
                  <Download size={14} />
                  Download Clean CSV
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.05, backgroundColor: "rgba(239, 68, 68, 0.2)" }}
                  whileTap={{ scale: 0.95 }}
                  onClick={handleClearData}
                  className="flex items-center gap-2 px-4 py-2 bg-rose-500/20 border border-rose-500/40 rounded-xl text-rose-300 font-semibold cursor-pointer text-xs transition-all"
                >
                  <Trash2 size={14} />
                  Clear Data
                </motion.button>
              </div>
            )}
          </div>
          
          {/* Dynamic columns helper */}
          {(() => {
            const columnKeys = data.length > 0 ? Object.keys(data[0]).filter(key => !['name', 'amount', 'date'].includes(key)) : [];
            return (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white/5 text-gray-300 text-sm uppercase tracking-wider">
                        {columnKeys.map(key => {
                          let label = key.replace(/_/g, ' ').toUpperCase();
                          if (key === 'id') label = 'RECORD ID';
                          if (key === 'customer_name') label = 'ENTITY NAME';
                          if (key === 'purchase_amount') label = 'PURCHASE AMOUNT (₹)';
                          if (key === 'status') label = 'STATUS';
                          if (key === 'processed_date') label = 'PROCESSED DATE';
                          return (
                            <th key={key} className="p-5 font-medium whitespace-nowrap">{label}</th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr>
                          <td colSpan={columnKeys.length || 5} className="p-10 text-center text-gray-400">
                            <div className="flex items-center justify-center gap-2">
                              <RefreshCw className="animate-spin text-cyan-400" size={20} />
                              Syncing database records...
                            </div>
                          </td>
                        </tr>
                      ) : data.length === 0 ? (
                        <tr>
                          <td colSpan={columnKeys.length || 5} className="p-10 text-center text-gray-400">
                            No records found in database. Configure your ETL source and trigger extraction above!
                          </td>
                        </tr>
                      ) : (
                        data.slice((currentPage - 1) * rowsPerPage, ((currentPage - 1) * rowsPerPage) + rowsPerPage).map((row, index) => (
                          <motion.tr 
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.1 + (index * 0.02) }}
                            key={row.id || index} 
                            className="border-b border-white/5 hover:bg-white/10 transition-colors"
                          >
                            {columnKeys.map(key => {
                              const val = row[key];
                              if (key === 'id') {
                                return <td key={key} className="p-5 font-mono text-cyan-400">#{val}</td>;
                              }
                              if (key === 'status' && typeof val === 'string') {
                                const displayStatus = val.charAt(0).toUpperCase() + val.slice(1);
                                return (
                                  <td key={key} className="p-5">
                                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${displayStatus === 'Completed' ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'}`}>
                                      {displayStatus}
                                    </span>
                                  </td>
                                );
                              }
                              if ((key === 'purchase_amount' || key === 'total_price' || key === 'unit_price' || key === 'price' || key === 'amount') && typeof val === 'number') {
                                return <td key={key} className="p-5 text-gray-300 font-mono">₹{val.toLocaleString()}</td>;
                              }
                              return (
                                <td key={key} className="p-5 text-sm text-gray-400 font-mono whitespace-nowrap max-w-[200px] truncate" title={String(val)}>
                                  {val === null || val === undefined ? '' : String(val)}
                                </td>
                              );
                            })}
                          </motion.tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}

          {/* Pagination Controls */}
          {data.length > rowsPerPage && (
            <div className="p-4 bg-white/5 border-t border-white/10 flex justify-between items-center text-sm text-gray-400 flex-wrap gap-3">
              <div>
                Showing <span className="font-semibold text-white">{((currentPage - 1) * rowsPerPage) + 1}</span> to{" "}
                <span className="font-semibold text-white">
                  {Math.min(((currentPage - 1) * rowsPerPage) + rowsPerPage, data.length)}
                </span>{" "}
                of <span className="font-semibold text-white">{data.length}</span> records
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  className="p-2 border border-white/10 rounded-lg hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-all"
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="flex items-center px-4 font-semibold text-white">
                  Page {currentPage} of {Math.ceil(data.length / rowsPerPage)}
                </div>
                <button
                  type="button"
                  disabled={currentPage === Math.ceil(data.length / rowsPerPage)}
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, Math.ceil(data.length / rowsPerPage)))}
                  className="p-2 border border-white/10 rounded-lg hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-all"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </motion.div>

      </div>
    </div>
  );
}

function KpiCard({ title, value, icon, delay }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      whileHover={{ scale: 1.04, rotateY: 3, rotateX: 3, boxShadow: "0 20px 40px -12px rgba(0,0,0,0.5)" }}
      className="bg-white/5 border border-white/10 backdrop-blur-lg rounded-2xl p-6 relative overflow-hidden group cursor-pointer"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
      
      <div className="flex justify-between items-start relative z-10">
        <div>
          <p className="text-gray-400 text-sm font-medium mb-1">{title}</p>
          <h3 className="text-3xl font-bold text-white tracking-tight">{value}</h3>
        </div>
        <div className="p-3 bg-white/5 rounded-xl border border-white/10 shadow-inner">
          {icon}
        </div>
      </div>
    </motion.div>
  );
}

export default App;
