import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import './styles.css';
import { App } from './App';

const racine = document.getElementById('racine');
if (!racine) throw new Error('Élément racine absent');
createRoot(racine).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
