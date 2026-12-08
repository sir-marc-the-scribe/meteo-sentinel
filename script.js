// =====================================================================
// STAZIONE METEO ECOWITT
// =====================================================================


// =====================================================================
// 1. CONFIGURAZIONE
// =====================================================================

const URL_REAL_TIME = 'https://api.ecowitt.net/api/v3/device/real_time';
const URL_STORICO = 'https://api.ecowitt.net/api/v3/device/history';

const INTERVALLO_AGGIORNAMENTO_MS = 60000; // 1 minuto

const CHIAVE_APP_KEY = 'appKey';
const CHIAVE_API_KEY = 'apiKey';
const CHIAVE_MAC = 'mac';


// =====================================================================
// 2. GRANDEZZE CON MINIMA E MASSIMA
// =====================================================================
// Per aggiungere un nuovo dato con min/max basta aggiungere un blocco
// a questa lista. Il resto del codice non va toccato.
//
// chiave              nome interno, deve essere unico
// nome                nome leggibile (usato nei messaggi di log)
// unita               unità mostrata accanto al valore
// sezioneStorico      sezione dell'API storico che contiene la serie
//                     (es. 'outdoor', 'wind', 'pressure')
// leggiSerieStorico   restituisce la serie { timestamp: valore } dallo storico
// leggiValoreAttuale  restituisce il valore attuale dai dati real time
// idMin, idMax        id degli elementi HTML per minima e massima
// idMinOra, idMaxOra  id degli elementi HTML per l'ora di minima e massima
//
// Gli elementi HTML sono tutti facoltativi: se un id non esiste
// nella pagina, quel campo viene semplicemente ignorato.

const GRANDEZZE_CON_ESTREMI = [
    {
        chiave: 'temperatura',
        nome: 'Temperatura',
        unita: '°C',
        sezioneStorico: 'outdoor',
        leggiSerieStorico: function (datiStorico) {
            return datiStorico?.outdoor?.temperature?.list;
        },
        leggiValoreAttuale: function (datiRealTime) {
            return datiRealTime?.outdoor?.temperature?.value;
        },
        idMin: 'displayTempMin',
        idMax: 'displayTempMax',
        idMinOra: 'displayTempMinTime',
        idMaxOra: 'displayTempMaxTime'
    },
    {
        chiave: 'umidita',
        nome: 'Umidità',
        unita: '%',
        sezioneStorico: 'outdoor',
        leggiSerieStorico: function (datiStorico) {
            return datiStorico?.outdoor?.humidity?.list;
        },
        leggiValoreAttuale: function (datiRealTime) {
            return datiRealTime?.outdoor?.humidity?.value;
        },
        idMin: 'displayHumMin',
        idMax: 'displayHumMax',
        idMinOra: 'displayHumMinTime',
        idMaxOra: 'displayHumMaxTime'
    },
    {
        chiave: 'vento_velocita',
        nome: 'Velocità vento',
        unita: 'Km/h',
        sezioneStorico: 'wind',
        leggiSerieStorico: function (datiStorico) {
            return datiStorico?.wind?.wind_speed?.list;
        },
        leggiValoreAttuale: function (datiRealTime) {
            return datiRealTime?.wind?.wind_speed?.value;
        },
        idMax: 'displayWindMax',
        idMaxOra: 'displayWindMaxTime'
    },
    {
        chiave: 'vento_raffica',
        nome: 'raffica vento',
        unita: 'Km/h',
        sezioneStorico: 'wind',
        leggiSerieStorico: function (datiStorico) {
            return datiStorico?.wind?.wind_gust?.list;
        },
        leggiValoreAttuale: function (datiRealTime) {
            return datiRealTime?.wind?.wind_gust?.value;
        },
        idMax: 'displayWindGustMax',
        idMaxOra: 'displayWindGustMaxTime'
    }
];


// =====================================================================
// 3. STATO
// =====================================================================

let timerAggiornamento = null;

// Elementi HTML generali, riempiti da trovaElementi()
let elementi = {};

// Elementi HTML di min/max, uno gruppo per ogni grandezza.
// Esempio: elementiEstremi['temperatura'].min
let elementiEstremi = {};

// Minime e massime di oggi, in memoria.
// giorno: giorno a cui si riferiscono i dati ("AAAA-MM-GG")
// valori: per ogni chiave { min: {valore, ora}, max: {valore, ora} } oppure null
let estremiOggi = creaEstremiVuoti();

function creaEstremiVuoti() {
    return { giorno: '', valori: {} };
}

function trovaElementi() {
    elementi = {
        // Pannello e stato connessione
        pannello: document.getElementById('station-params'),
        stato: document.getElementById('connect-status'),

        // Campi di input delle credenziali
        inputAppKey: document.getElementById('appkey'),
        inputApiKey: document.getElementById('apikey'),
        inputMac: document.getElementById('mac'),

        // Temperatura e umidità
        temp: document.getElementById('displayTemp'),
        umidita: document.getElementById('displayHum'),

        // Vento
        ventoVelocita: document.getElementById('displayWindSpeed'),
        ventoDirezione: document.getElementById('displayWindDir'),
        ventoRaffica: document.getElementById('displayWindGust'),

        // Pressione
        pressioneRelativa: document.getElementById('displayPressureRel'),
        pressioneAssoluta: document.getElementById('displayPressureAbs'),

        // Pioggia
        pioggiaEvento: document.getElementById('displayRainEvent'),
        pioggiaGiorno: document.getElementById('displayRainDaily'),
        pioggiaSettimana: document.getElementById('displayRainWeekly'),
        pioggiaMese: document.getElementById('displayRainMonthly'),
        pioggiaAnno: document.getElementById('displayRainYearly'),
        pioggiaIntensita: document.getElementById('displayRainRate'),

        // Sole
        solare: document.getElementById('displaySolar'),
        uvi: document.getElementById('displayUVI'),

        // Batteria
        batteria: document.getElementById('displayBattery')
    };

    // Elementi di min/max, in base alla lista delle grandezze
    elementiEstremi = {};

    for (const grandezza of GRANDEZZE_CON_ESTREMI) {
        elementiEstremi[grandezza.chiave] = {
            min: document.getElementById(grandezza.idMin),
            max: document.getElementById(grandezza.idMax),
            minOra: document.getElementById(grandezza.idMinOra),
            maxOra: document.getElementById(grandezza.idMaxOra)
        };
    }
}


// =====================================================================
// 4. FUNZIONI DI SUPPORTO
// =====================================================================

// Aggiunge zero davanti ai numeri a una cifra: 5 -> "05"
function dueCifre(numero) {
    return String(numero).padStart(2, '0');
}

// Data in formato "AAAA-MM-GG"
function formattaGiorno(data) {
    const anno = data.getFullYear();
    const mese = dueCifre(data.getMonth() + 1);
    const giorno = dueCifre(data.getDate());

    return `${anno}-${mese}-${giorno}`;
}

// Data e ora in formato "AAAA-MM-GG HH:MM:SS" (richiesto dall'API storico)
function formattaDataApi(data) {
    const ore = dueCifre(data.getHours());
    const minuti = dueCifre(data.getMinutes());
    const secondi = dueCifre(data.getSeconds());

    return `${formattaGiorno(data)} ${ore}:${minuti}:${secondi}`;
}

// Timestamp in secondi (come li restituisce Ecowitt) -> "HH:MM" ora italiana
function formattaOra(timestampSecondi) {
    const data = new Date(Number(timestampSecondi) * 1000);

    return data.toLocaleTimeString('it-IT', {
        timeZone: 'Europe/Rome',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Ora attuale in formato "HH:MM"
function oraAttuale() {
    return formattaOra(Date.now() / 1000);
}

// Converte un valore dell'API in numero.
// Restituisce null se il valore manca o non è un numero valido.
// (Serve perché Number(null) e Number('') darebbero 0.)
function leggiNumero(valoreGrezzo) {
    if (valoreGrezzo === undefined || valoreGrezzo === null || valoreGrezzo === '') {
        return null;
    }

    const numero = Number(valoreGrezzo);

    if (Number.isNaN(numero)) {
        return null;
    }

    return numero;
}

// Costruisce l'URL completo di una chiamata API
function costruisciUrl(urlBase, parametri) {
    return urlBase + '?' + new URLSearchParams(parametri);
}


// =====================================================================
// 5. VISUALIZZAZIONE DEI DATI
// =====================================================================

// Scrive un testo in un elemento, solo se l'elemento esiste
function scriviSeEsiste(elemento, testo) {
    if (elemento) {
        elemento.textContent = testo;
    }
}

// Scrive "valore unità" in un elemento. Se il dato manca scrive "--".
function mostraDato(elemento, valore, unita, nomeDato) {
    if (!elemento) {
        console.warn(`Elemento HTML non trovato: ${nomeDato}`);
        return;
    }

    // Un sensore può non essere disponibile senza compromettere la connessione
    if (valore === undefined || valore === null || valore === '') {
        elemento.textContent = '--';
        console.warn(`Dato non disponibile: ${nomeDato}`);
        return;
    }

    elemento.textContent = `${valore} ${unita}`;
}

// La batteria mostra un testo invece di un numero
function mostraBatteria(elemento, valore) {
    if (!elemento) {
        console.warn('Elemento HTML non trovato: batteria');
        return;
    }

    if (valore === undefined || valore === null || valore === '') {
        elemento.textContent = '--';
        console.warn('Dato non disponibile: batteria');
        return;
    }

    if (Number(valore) === 0) {
        elemento.textContent = 'Normale';
    } else {
        elemento.textContent = 'Scarica';
    }
}

// Mostra tutti i valori in tempo reale
function mostraDatiRealTime(d) {
    // Temperatura e umidità
    mostraDato(elementi.temp,    d?.outdoor?.temperature?.value, '°C', 'Temperatura');
    mostraDato(elementi.umidita, d?.outdoor?.humidity?.value,    '%',  'Umidità');

    // Vento
    mostraDato(elementi.ventoVelocita,  d?.wind?.wind_speed?.value,     'Km/h', 'Vel. vento');
    mostraDato(elementi.ventoDirezione, d?.wind?.wind_direction?.value, '°',    'Dir. vento');
    mostraDato(elementi.ventoRaffica,   d?.wind?.wind_gust?.value,      'Km/h', 'Raffic. vento');

    // Pressione
    mostraDato(elementi.pressioneRelativa, d?.pressure?.relative?.value, 'hPa', 'Press. rel.');
    mostraDato(elementi.pressioneAssoluta, d?.pressure?.absolute?.value, 'hPa', 'Press. abs.');

    // Pioggia
    mostraDato(elementi.pioggiaEvento,    d?.rainfall?.event?.value,     'mm', 'Rain event');
    mostraDato(elementi.pioggiaGiorno,    d?.rainfall?.daily?.value,     'mm', 'Rain daily');
    mostraDato(elementi.pioggiaSettimana, d?.rainfall?.weekly?.value,    'mm', 'Rain weekly');
    mostraDato(elementi.pioggiaMese,      d?.rainfall?.monthly?.value,   'mm', 'Rain monthly');
    mostraDato(elementi.pioggiaAnno,      d?.rainfall?.yearly?.value,    'mm', 'Rain yearly');
    mostraDato(elementi.pioggiaIntensita, d?.rainfall?.rain_rate?.value, 'mm', 'Rain rate');

    // Sole
    mostraDato(elementi.solare, d?.solar_and_uvi?.solar?.value, 'W/m^2', 'solar');
    mostraDato(elementi.uvi,    d?.solar_and_uvi?.uvi?.value,   'UVI',   'UVI');

    // Batteria
    mostraBatteria(elementi.batteria, d?.battery?.sensor_array?.value);
}

// Mostra minima, massima e rispettive ore di UNA grandezza
function mostraEstremiGrandezza(grandezza) {
    const el = elementiEstremi[grandezza.chiave];
    const estremi = estremiOggi.valori[grandezza.chiave];

    if (!estremi) {
        scriviSeEsiste(el.min, '--');
        scriviSeEsiste(el.max, '--');
        scriviSeEsiste(el.minOra, '--');
        scriviSeEsiste(el.maxOra, '--');
        return;
    }

    scriviSeEsiste(el.min, `${estremi.min.valore} ${grandezza.unita}`);
    scriviSeEsiste(el.max, `${estremi.max.valore} ${grandezza.unita}`);
    scriviSeEsiste(el.minOra, estremi.min.ora);
    scriviSeEsiste(el.maxOra, estremi.max.ora);
}

// Mostra minime e massime di TUTTE le grandezze
function mostraTuttiGliEstremi() {
    for (const grandezza of GRANDEZZE_CON_ESTREMI) {
        mostraEstremiGrandezza(grandezza);
    }
}

// Mostra lo stato della connessione (ONLINE / OFFLINE / Errore ...)
// colore: nome di una variabile CSS (es. '--success'), oppure null per il colore di default
function mostraStato(testo, colore) {
    elementi.stato.textContent = testo;

    if (colore) {
        elementi.stato.style.setProperty('color', `var(${colore})`);
    } else {
        elementi.stato.style.removeProperty('color');
    }
}

function apriPannello() {
    if (elementi.pannello && elementi.pannello.tagName === 'DETAILS') {
        elementi.pannello.open = true;
    }
}

function chiudiPannello() {
    if (elementi.pannello && elementi.pannello.tagName === 'DETAILS') {
        elementi.pannello.open = false;
    }
}

// Riporta tutti i valori a "--" (usato alla disconnessione)
function azzeraValori() {
    // Valori in tempo reale
    for (const nome in elementi) {
        // Salto pannello, stato e campi di input
        if (nome === 'pannello' || nome === 'stato') {
            continue;
        }
        if (nome === 'inputAppKey' || nome === 'inputApiKey' || nome === 'inputMac') {
            continue;
        }

        scriviSeEsiste(elementi[nome], '--');
    }

    // Minime e massime
    estremiOggi = creaEstremiVuoti();
    mostraTuttiGliEstremi();
}


// =====================================================================
// 6. CHIAMATE API
// =====================================================================

// Esegue una chiamata e controlla che Ecowitt risponda senza errori.
// Restituisce il JSON, oppure lancia un errore.
async function chiamaApi(url) {
    const response = await fetch(url);
    const json = await response.json();

    if (!response.ok) {
        throw new Error(json.msg || `HTTP ${response.status}`);
    }

    if (Number(json.code) !== 0) {
        throw new Error(json.msg || 'Errore API');
    }

    return json;
}

// Dati attuali della stazione
async function richiediDatiRealTime(appKey, apiKey, mac) {
    const url = costruisciUrl(URL_REAL_TIME, {
        application_key: appKey,
        api_key: apiKey,
        mac: mac,
        call_back: 'all',
        temp_unitid: '1',
        pressure_unitid: '3',
        rainfall_unitid: '12',
        wind_speed_unitid: '7',
    });

    const json = await chiamaApi(url);

    if (!json.data) {
        throw new Error('Risposta Ecowitt senza dati');
    }

    return json.data;
}

// Elenco delle sezioni dello storico da richiedere, senza ripetizioni.
// Esempio: 'outdoor,wind'
function elencoSezioniStorico() {
    const sezioni = [];

    for (const grandezza of GRANDEZZE_CON_ESTREMI) {
        if (!sezioni.includes(grandezza.sezioneStorico)) {
            sezioni.push(grandezza.sezioneStorico);
        }
    }

    return sezioni.join(',');
}

// Storico di oggi (da mezzanotte a ora) per tutte le sezioni necessarie.
// Restituisce il campo "data" della risposta.
async function richiediDatiStoricoOggi(appKey, apiKey, mac) {
    const adesso = new Date();
    const mezzanotte = new Date(adesso.getFullYear(), adesso.getMonth(), adesso.getDate());

    const url = costruisciUrl(URL_STORICO, {
        application_key: appKey,
        api_key: apiKey,
        mac: mac,
        start_date: formattaDataApi(mezzanotte),
        end_date: formattaDataApi(adesso),
        call_back: elencoSezioniStorico(),
        temp_unitid: '1',
        pressure_unitid: '3',
        wind_speed_unitid: '7',
    });

    const json = await chiamaApi(url);
    document.getElementById('time-update').innerText = dueCifre(adesso.getHours()) + ":" + dueCifre(adesso.getMinutes());
    return json.data;
}


// =====================================================================
// 7. CALCOLO MINIMA E MASSIMA
// =====================================================================

// Cerca minima e massima nella serie { timestamp: valore }.
// Restituisce { min: {valore, ora}, max: {valore, ora} } oppure null se non ci sono dati validi.
function trovaEstremi(serie) {
    let min = null;
    let max = null;

    for (const [timestamp, valoreGrezzo] of Object.entries(serie)) {
        const valore = leggiNumero(valoreGrezzo);

        if (valore === null) {
            continue;
        }

        if (min === null || valore < min.valore) {
            min = { valore: valore, ora: formattaOra(timestamp) };
        }

        if (max === null || valore > max.valore) {
            max = { valore: valore, ora: formattaOra(timestamp) };
        }
    }

    if (min === null || max === null) {
        return null;
    }

    return { min: min, max: max };
}

// Se è cambiato il giorno, cancella le minime e massime del giorno precedente
function azzeraEstremiSeNuovoGiorno() {
    const oggi = formattaGiorno(new Date());

    if (estremiOggi.giorno !== oggi) {
        estremiOggi = creaEstremiVuoti();
        estremiOggi.giorno = oggi;
    }
}

// Scarica lo storico di oggi e ricalcola minime e massime di tutte le grandezze.
// Se la chiamata fallisce, restano i valori già in memoria.
async function caricaEstremiDaStorico(appKey, apiKey, mac) {
    try {
        const datiStorico = await richiediDatiStoricoOggi(appKey, apiKey, mac);

        for (const grandezza of GRANDEZZE_CON_ESTREMI) {
            const serie = grandezza.leggiSerieStorico(datiStorico);

            if (serie && typeof serie === 'object') {
                estremiOggi.valori[grandezza.chiave] = trovaEstremi(serie);
            } else {
                estremiOggi.valori[grandezza.chiave] = null;
            }
        }

    } catch (errore) {
        console.warn('Errore recupero min/max da API history:', errore);
    }
}

// Confronta il valore attuale con minima e massima di UNA grandezza
// e le aggiorna se il valore attuale le supera.
// Serve perché lo storico può essere in ritardo rispetto al dato real time.
function confrontaConValoreAttuale(grandezza, datiRealTime) {
    const valoreAttuale = leggiNumero(grandezza.leggiValoreAttuale(datiRealTime));

    if (valoreAttuale === null) {
        return;
    }

    const ora = oraAttuale();
    let estremi = estremiOggi.valori[grandezza.chiave];

    // Nessun dato dallo storico: il valore attuale è sia minimo che massimo
    if (!estremi) {
        estremiOggi.valori[grandezza.chiave] = {
            min: { valore: valoreAttuale, ora: ora },
            max: { valore: valoreAttuale, ora: ora }
        };
        return;
    }

    if (valoreAttuale < estremi.min.valore) {
        estremi.min = { valore: valoreAttuale, ora: ora };
    }

    if (valoreAttuale > estremi.max.valore) {
        estremi.max = { valore: valoreAttuale, ora: ora };
    }
}

// Aggiorna minime e massime di tutte le grandezze:
// 1. azzera se è iniziato un nuovo giorno
// 2. ricalcola dallo storico
// 3. confronta con il valore attuale
// 4. mostra i risultati
async function aggiornaEstremi(appKey, apiKey, mac, datiRealTime) {
    azzeraEstremiSeNuovoGiorno();

    await caricaEstremiDaStorico(appKey, apiKey, mac);

    for (const grandezza of GRANDEZZE_CON_ESTREMI) {
        confrontaConValoreAttuale(grandezza, datiRealTime);
    }

    mostraTuttiGliEstremi();
}


// =====================================================================
// 8. CREDENZIALI SALVATE (localStorage)
// =====================================================================

function salvaCredenziali(appKey, apiKey, mac) {
    localStorage.setItem(CHIAVE_APP_KEY, appKey);
    localStorage.setItem(CHIAVE_API_KEY, apiKey);
    localStorage.setItem(CHIAVE_MAC, mac);
    console.log('Credenziali salvate nel localStorage!');
}

// Restituisce { appKey, apiKey, mac } oppure null se manca qualcosa
function leggiCredenziali() {
    const appKey = localStorage.getItem(CHIAVE_APP_KEY);
    const apiKey = localStorage.getItem(CHIAVE_API_KEY);
    const mac = localStorage.getItem(CHIAVE_MAC);

    if (!appKey || !apiKey || !mac) {
        return null;
    }

    return { appKey: appKey, apiKey: apiKey, mac: mac };
}

function cancellaCredenziali() {
    localStorage.removeItem(CHIAVE_APP_KEY);
    localStorage.removeItem(CHIAVE_API_KEY);
    localStorage.removeItem(CHIAVE_MAC);
}


// =====================================================================
// 9. AGGIORNAMENTO DATI
// =====================================================================

// Scarica e mostra tutti i dati. Restituisce true se è andato tutto bene.
// Viene chiamata alla connessione e poi ogni minuto dal timer.
async function aggiornaDati(appKey, apiKey, mac) {
    try {
        const datiRealTime = await richiediDatiRealTime(appKey, apiKey, mac);
        console.log(datiRealTime);

        mostraDatiRealTime(datiRealTime);
        await aggiornaEstremi(appKey, apiKey, mac, datiRealTime);

        mostraStato('ONLINE', '--success');
        return true;

    } catch (errore) {
        console.error(errore);
        mostraStato('Errore connessione', '--danger');

        // Alert solo se non eravamo già connessi
        // (evita un popup ogni minuto se cade la rete)
        if (timerAggiornamento === null) {
            alert(errore.message);
        }
        return false;
    }
}

function avviaTimer(appKey, apiKey, mac) {
    if (timerAggiornamento !== null) {
        clearInterval(timerAggiornamento);
    }

    timerAggiornamento = setInterval(function () {
        aggiornaDati(appKey, apiKey, mac);
    }, INTERVALLO_AGGIORNAMENTO_MS);
}

function fermaTimer() {
    if (timerAggiornamento !== null) {
        clearInterval(timerAggiornamento);
        timerAggiornamento = null;
    }
}


// =====================================================================
// 10. CONNESSIONE E DISCONNESSIONE
// =====================================================================

// Prima connessione: verifica le credenziali, le salva (se richiesto),
// chiude il pannello e avvia il timer.
async function avviaConnessione(appKey, apiKey, mac, salvaDati) {
    mostraStato('Connessione...', null);

    const successo = await aggiornaDati(appKey, apiKey, mac);

    if (!successo) {
        return;
    }

    if (salvaDati) {
        salvaCredenziali(appKey, apiKey, mac);
    }

    // Il pannello si chiude SOLO alla prima connessione riuscita
    chiudiPannello();
    avviaTimer(appKey, apiKey, mac);
}

// Collegata al pulsante "Connetti"
async function connetti() {
    const appKey = elementi.inputAppKey.value.trim();
    const apiKey = elementi.inputApiKey.value.trim();
    const mac = elementi.inputMac.value.trim();

    if (!appKey || !apiKey || !mac) {
        alert('Compila tutti i campi!');
        return;
    }

    await avviaConnessione(appKey, apiKey, mac, true);
}

// Collegata al pulsante "Disconnetti"
function disconnetti() {
    fermaTimer();
    cancellaCredenziali();

    elementi.inputAppKey.value = '';
    elementi.inputApiKey.value = '';
    elementi.inputMac.value = '';

    mostraStato('OFFLINE', null);
    azzeraValori();
    apriPannello();
}


// =====================================================================
// 11. AVVIO DELLA PAGINA
// =====================================================================

// Al caricamento, se ci sono credenziali salvate ci si connette da soli
window.addEventListener('DOMContentLoaded', function () {
    trovaElementi();

    const credenziali = leggiCredenziali();

    if (credenziali === null) {
        console.log('Nessun dato salvato completo nel localStorage. In attesa di inserimento manuale.');
        return;
    }

    elementi.inputAppKey.value = credenziali.appKey;
    elementi.inputApiKey.value = credenziali.apiKey;
    elementi.inputMac.value = credenziali.mac;

    // false: i dati sono già salvati
    avviaConnessione(credenziali.appKey, credenziali.apiKey, credenziali.mac, false);
});