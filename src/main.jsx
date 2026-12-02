/* PMS — Project Monitoring System. Entry point. */
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

// StrictMode is intentionally not used: page "intents" (e.g. open a record, start a form) are consumed in effects,
// and StrictMode's double-invoked effects in development would replay them.
createRoot(document.getElementById('root')).render(<App />);
