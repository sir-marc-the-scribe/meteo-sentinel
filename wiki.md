# Wiki — Significato dei parametri e dei dati meteo

In questa pagina trovi il significato delle voci principali presenti nella dashboard e dei dati letti dalla stazione meteo Ecowitt.

## Parametri di connessione

* **API Key:** chiave personale associata al tuo account Ecowitt, necessaria per autorizzare le richieste all'API cloud.
* **Application Key:** chiave identificativa dell'applicazione che legge i dati della stazione.
* **Indirizzo MAC:** codice univoco del gateway o della stazione meteo (es. `24:4C:AB:6C:2A:70`) che indica quale dispositivo interrogare.
* **Stato ONLINE:** indica che il collegamento con i servizi Ecowitt è attivo e la stazione sta inviando aggiornamenti.

## Dati ambientali e meteo

* **Temperatura:** temperatura esterna rilevata in tempo reale dal sensore (espressa in `°C`).
* **Umidità:** umidità relativa dell'aria esterna, espressa in percentuale (`%`). Un valore elevato indica aria vicina alla saturazione.
* **Velocità del vento:** velocità media del vento rilevata dall'anemometro (espressa in `Km/h`).
* **Raffica di vento:** picco massimo momentaneo raggiunto dal vento rispetto alla velocità media.
* **Direzione del vento:** provenienza del vento espressa in gradi (`0°`–`360°`) o punti cardinali.
* **Pressione atmosferica:** peso della colonna d'aria sul sensore.
  * **Pressione relativa:** riportata al livello del mare, è quella usata nei bollettini meteo per confrontare località a quote diverse (in `hPa`).
  * **Pressione assoluta:** misurata direttamente all'altitudine in cui si trova la stazione.
* **Pioggia:** quantità di precipitazione rilevata dal pluviometro.
  * **Tasso orario (`mm/h`):** intensità della pioggia in quel momento.
  * **Accumulo giornaliero (`mm`):** millimetri di pioggia caduti dall'inizio della giornata (1 mm corrisponde a 1 litro d'acqua su un metro quadrato).
* **Radiazione solare e Indice UV:** l'irraggiamento solare misura la potenza della luce del sole (`W/m²`), mentre l'indice UV indica l'intensità dei raggi ultravioletti.