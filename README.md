# S-Tuner

Accordatore per chitarra e tracciatore in tempo reale della voce cantata. Funziona nel browser, senza installazione e senza dipendenze.

## Cosa fa

- **Accordatore**: lancetta, barra a LED, stroboscopio o solo numeri, con lo scarto in centesimi di semitono (fino a due decimali). Riconosce da solo la corda; toccane una per bloccarla.
- **Accordature**: standard, drop D, DADGAD, open G, open D, 7 corde, basso, ukulele, cromatica e una personalizzata.
- **Voce**: il tracciato scorre in orizzontale su una griglia simile a un piano roll, con nota, centesimi e hertz. In pausa si trascina per rivedere il canto; tocca un punto per leggerne l'intonazione. I tasti a sinistra suonano la nota.
- **Menu**: tema, colori, nomi delle note (Do Re Mi o C D E), La4 di riferimento, tolleranza, velocità di risposta, zoom, scala evidenziata, griglia in secondi o battute, microfono e soglia del silenzio.

L'audio viene analizzato sul dispositivo e non viene registrato né inviato. Le impostazioni restano nel browser.

## Pubblicarla con GitHub Pages

1. Crea un repository e carica tutti i file di questa cartella, mantenendo la cartella `js`.
2. Apri **Settings → Pages**, scegli **Deploy from a branch**, poi `main` e `/ (root)`.
3. Dopo qualche minuto l'app è su `https://TUO-NOME.github.io/NOME-REPOSITORY/`.

Il microfono richiede una pagina https, e GitHub Pages lo è.

## Provarla sul computer

```bash
python3 -m http.server 8123
```

Poi apri `http://localhost:8123`. Aprire direttamente `index.html` non funziona, perché il browser blocca i moduli JavaScript sui file locali.

## Test

```bash
node --test test/*.mjs
```

La frequenza è stimata con il metodo McLeod (`js/pitch.js`). Nei test su segnali sintetici l'errore massimo è circa 0,01 centesimi su toni puliti e 0,5 con rumore. Con uno strumento vero contano anche il microfono, la stanza e le oscillazioni della corda.
