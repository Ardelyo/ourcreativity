import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

/** Satu baris log sistem (dulu didefinisikan di Studio lama). */
export interface LogEntry {
    id: string;
    timestamp: number;
    message: string;
    type: 'info' | 'success' | 'error' | 'warning' | 'process';
}

interface SystemLogContextType {
    logs: LogEntry[];
    addLog: (message: string, type?: LogEntry['type']) => void;
    clearLogs: () => void;
    isOpen: boolean;
    setIsOpen: (open: boolean) => void;
    isVisible: boolean;
    setIsVisible: (visible: boolean) => void;
}

const SystemLogContext = createContext<SystemLogContextType | undefined>(undefined);

export const SystemLogProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [isVisible, setIsVisible] = useState(true);
    const location = useLocation();

    // Check if we are on a mobile path/device (simplified, can be improved)
    const isMobile = window.innerWidth < 768;

    const addLog = useCallback((message: string, type: LogEntry['type'] = 'info') => {
        const newLog: LogEntry = {
            id: Math.random().toString(36).substring(7),
            timestamp: Date.now(),
            type,
            message
        };
        setLogs(prev => [...prev.slice(-49), newLog]); // Keep last 50
        setIsOpen(true);
        setIsVisible(true);
    }, []);

    const clearLogs = useCallback(() => {
        setLogs([]);
    }, []);

    const handleVanish = () => {
        setIsVisible(false);
        setIsOpen(false);
    };

    return (
        <SystemLogContext.Provider value={{
            logs,
            addLog,
            clearLogs,
            isOpen,
            setIsOpen,
            isVisible,
            setIsVisible
        }}>
            {children}
        </SystemLogContext.Provider>
    );
};

export const useSystemLog = () => {
    const context = useContext(SystemLogContext);
    if (!context) {
        throw new Error('useSystemLog must be used within a SystemLogProvider');
    }
    return context;
};
