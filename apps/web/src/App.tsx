import { useEffect, useRef } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router';
import { useTitre } from './composants/Commun';
import { Accueil } from './pages/Accueil';
import { Demande } from './pages/Demande';
import { Envoyee } from './pages/Envoyee';
import { Fiche } from './pages/Fiche';
import { PageClient } from './pages/PageClient';
import { Tableau } from './pages/Tableau';

function Introuvable() {
  useTitre('Page introuvable');
  return <section className="page probleme"><h1>Cette page n’existe pas</h1><p>L’adresse est peut-être incomplète.</p><Link className="bouton" to="/">Revenir à l’accueil</Link></section>;
}

export function App() {
  const { pathname } = useLocation();
  const contenu = useRef<HTMLElement>(null);
  const premier = useRef(true);
  useEffect(() => {
    if (premier.current) { premier.current = false; return; }
    window.scrollTo(0, 0);
    contenu.current?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    <>
      <a className="evitement" href="#contenu">Aller au contenu</a>
      <p className="ruban">Démonstration : entreprise et prix fictifs. Ne saisissez pas de vraies données.</p>
      <header className="entete">
        <Link className="logo" to="/">Devis Express</Link>
        <nav aria-label="Navigation principale"><NavLink to="/demande">Demander un devis</NavLink><NavLink to="/entreprise">Côté entreprise</NavLink></nav>
      </header>
      <main id="contenu" ref={contenu} tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Accueil />} />
          <Route path="/demande" element={<Demande />} />
          <Route path="/demande/envoyee/:id" element={<Envoyee />} />
          <Route path="/entreprise" element={<Tableau />} />
          <Route path="/entreprise/devis/:id" element={<Fiche />} />
          <Route path="/d/:jeton" element={<PageClient />} />
          <Route path="*" element={<Introuvable />} />
        </Routes>
      </main>
      <footer className="pied">
        <p>Conçu et développé par <a href="https://mbolatiana.com">Mbolatiana Raharinjatovo</a>.</p>
        <p>Votre espace est privé et s’efface après 24 heures.</p>
      </footer>
    </>
  );
}
