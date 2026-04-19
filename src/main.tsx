import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { Toaster } from '@/components/ui/sonner';
import './styles.css';

document.documentElement.classList.add('dark');

ReactDOM.createRoot(document.getElementById('app')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
      <Toaster richColors position="bottom-center" />
    </HashRouter>
  </React.StrictMode>
);
