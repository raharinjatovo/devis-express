import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { config } from 'zod';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import './styles.css';
import { App } from './App';

// La politique de sécurité de la page interdit la génération de code.
config({ jitless: true });

const racine = document.getElementById('racine');
if (!racine) throw new Error('Élément racine absent');
createRoot(racine).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
