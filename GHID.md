# Seara de jocuri: ghid

## 1. Turso
1. Creează cont pe https://turso.tech, apoi o bază de date (butonul *Create Database*).
2. Copiază adresa bazei (`libsql://...`) și generează un token cu drept de citire și scriere.
3. Pune-le în `config.js` la `TURSO_URL` și `TURSO_TOKEN`. Tabelele se creează singure la prima autentificare de admin.

## 2. Rulare locală
În folderul dezarhivat: `python -m http.server 8000`, apoi deschide http://localhost:8000.

## 3. GitHub Pages
1. Creează un repository și încarcă toate fișierele (`index.html` în rădăcină).
2. *Settings → Pages → Deploy from a branch → main / (root)*.
3. După 1–2 minute apare adresa site-ului. Linkurile au forma `.../#/s/ID`, deci merg și la refresh, fără 404.

## 4. Parola de admin
Schimbă `ADMIN_PASS` (și opțional `ADMIN_USER`) în `config.js`, apoi publică din nou.

## 5. Securitate, pe scurt
Protecția de admin este **doar de interfață**. Oricine deschide sursa site-ului vede parola și tokenul Turso și poate citi, modifica sau șterge toată baza. E potrivit doar pentru un grup de încredere:
- folosește o bază separată, fără date personale sensibile, și o parolă pe care nu o mai folosești nicăieri;
- dacă apar probleme, revocă tokenul în Turso și generează altul;
- pentru protecție reală e nevoie de un backend (de exemplu funcții Vercel sau Cloudflare).

## 6. Google Sheets sau fișier
- Primul rând: `Nume, Nr. Jcători, Vârstă, Tip, Limbă, Link, Jucat`. Foaia: `Actuale`.
- În Google Sheets: *Share → General access → Anyone with the link → Viewer*.
- Dacă linkul nu poate fi citit: *File → Download → .xlsx* și încarcă fișierul.
- La fișiere fără foaia `Actuale` se folosește prima foaie.

## 7. Prima sesiune
Deschide site-ul → *Administrare* → autentificare → completează numele, bifează secțiunile, alege lista, verifică previzualizarea → *Creează sesiunea* → trimite linkul în grup.

## 8. Probleme frecvente
- **Poze lipsă:** linkurile directe către imagini merg cel mai sigur. Pentru pagini web se folosește serviciul gratuit microlink.io, care are limită zilnică și poate fi blocat de unele site-uri. Atunci apare pionul ♟.
- **„Nu am putut ajunge la baza de date”:** verifică URL-ul, tokenul și internetul.
- **Butoanele OK/Cancel din ferestrele de confirmare** apar în limba browserului.
- **Ștergerea datelor de test:** în consola SQL din Turso, rulează pe rând:
  `DELETE FROM votes;` `DELETE FROM games;` `DELETE FROM people;` `DELETE FROM sessions;`
- **Modificările nu apar:** reîncarcă forțat pagina (Ctrl+F5).

## 9. Verificare după configurare
Creează o sesiune de test → intră ca prieten (fereastră privată) → filtrează → votează → propune → „Îl am eu!” → Clasament → închide votarea → copiază rezumatul → unifică două nume.
