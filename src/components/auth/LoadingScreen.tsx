import React from 'react';

/** Kurzer Ladezustand im Look des Design Renew (vor dem Login, daher ohne Farbwelt-Kontext). */
export const LoadingScreen: React.FC = () => (
  <div className="min-h-screen bg-black flex items-center justify-center" role="status" aria-label="Financebaby lädt">
    <div className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center text-xl font-extrabold tracking-[-.04em] animate-pulse">sf</div>
  </div>
);
