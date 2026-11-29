/* Firmen-Fixkosten bekommen Muss/Kann (necessity). Kategorien einzelner Plan-Posten geradeziehen. Geschenke = schwankt (Budget). */
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS necessity text CHECK (necessity IN ('muss', 'kann'));
UPDATE public.transactions SET necessity = 'muss' WHERE ring = 'firma' AND type = 'expense' AND necessity IS NULL;
UPDATE public.transactions SET necessity = 'kann' WHERE ring = 'firma' AND type = 'expense' AND (title ILIKE 'ChatGPT%' OR title ILIKE 'Claude (%' OR title ILIKE 'X Premium%' OR title ILIKE 'ElevenLabs Abos%' OR title ILIKE '%higgsfield%');
UPDATE public.transactions SET category = 'Strom & Heizen' WHERE title ILIKE 'Strom EVN%';
UPDATE public.transactions SET category = 'Wohnen & Gemeinde' WHERE category = 'Haus & Renovierung' AND (title ILIKE 'Gemeinde%' OR title ILIKE 'Grundsteuer%' OR title ILIKE 'Kanal%' OR title ILIKE 'Müll%');
UPDATE public.transactions SET category = 'Strom & Heizen' WHERE category = 'Haus & Renovierung' AND title ILIKE 'Rauchfang%';
UPDATE public.transactions SET category = 'Schulden & Raten' WHERE title ILIKE 'Universal Versand%';
UPDATE public.transactions SET kind = 'schwankt' WHERE title ILIKE 'Weihnachten & Geburtstage%';
