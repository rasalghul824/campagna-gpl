# Generatore di schede di prova

Crea schede GPL compilate "a mano" con dati casuali e fotografate in modo realistico
(prospettiva, rotazione, ombre, sfocatura, compressione come nell'app), con il risultato
atteso accanto, per misurare la lettura con `npm run valuta-lettura` senza stampare nulla.

- 20 schede "normali", 7 "difficili", 3 "molto difficili" (poca luce, sfocate, storte)
- 5 stili di scrittura a mano, date in formati diversi (04/12/26, 4/12, 04-12-2026…), litri con virgola o punto
- targa in SCHEDA N° e su ogni riga (a volte con spazi o trattini), timbri e firme, a volte mancanti
- 3 schede con una riga lasciata vuota in mezzo (per controllare la numerazione delle righe)

Servono (esclusi da GitHub): `modello.png` (il PDF della scheda convertito a 200 dpi:
`pdftoppm -r 200 -png -singlefile scheda.pdf modello`) e la cartella `font/` con font
stile "a mano" (es. Patrick Hand, Kalam, Gochi Hand, Architects Daughter, Shadows Into Light
da Google Fonts).

```bash
python3 genera.py ../../prove-tessere 30 2026
```

Limite: una scrittura generata è più regolare di quella vera. I risultati vanno confermati
con alcune schede reali compilate al banco.
