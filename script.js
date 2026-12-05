let timerAggiornamento = null;
const pannello = document.getElementById('station-params');

function aggiornaDato(elemento, valore, unita, nomeDato) {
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

    if (nomeDato === "battery") {
        elemento.textContent = Number(valore) === 0 ? "Normale" : "Scarica";
    } else {
        elemento.textContent = `${valore} ${unita}`;
    }
}

async function aggiornaMinMaxDaApi(appKey, apiKey, mac) {
    const now = new Date();
    const anno = now.getFullYear();
    const mese = String(now.getMonth() + 1).padStart(2, '0');
    const giorno = String(now.getDate()).padStart(2, '0');
    const ore = String(now.getHours()).padStart(2, '0');
    const minuti = String(now.getMinutes()).padStart(2, '0');
    const secondi = String(now.getSeconds()).padStart(2, '0');

    const startDate = `${anno}-${mese}-${giorno} 00:00:00`;
    const endDate = `${anno}-${mese}-${giorno} ${ore}:${minuti}:${secondi}`;

    const params = new URLSearchParams({
        application_key: appKey,
        api_key: apiKey,
        mac: mac,
        start_date: startDate,
        end_date: endDate,
        call_back: 'outdoor',
        temp_unitid: '1'
    });

    const url = 'https://api.ecowitt.net/api/v3/device/history?' + params;

    try {
        const response = await fetch(url);
        const json = await response.json();

        if (!response.ok || Number(json.code) !== 0) {
            throw new Error(json.msg || `Errore storico HTTP ${response.status}`);
        }

        const serie = json?.data?.outdoor?.temperature?.list;
        if (!serie || typeof serie !== 'object') {
            aggiornaDato(displayTempMin, null, '°C', 'Temp. min');
            aggiornaDato(displayTempMax, null, '°C', 'Temp. max');
            return;
        }

        const valori = Object.values(serie)
            .map(v => Number(v))
            .filter(v => !Number.isNaN(v));

        if (valori.length === 0) {
            aggiornaDato(displayTempMin, null, '°C', 'Temp. min');
            aggiornaDato(displayTempMax, null, '°C', 'Temp. max');
            return;
        }

        const minTemp = Math.min(...valori);
        const maxTemp = Math.max(...valori);

        aggiornaDato(displayTempMin, minTemp, '°C', 'Temp. min');
        aggiornaDato(displayTempMax, maxTemp, '°C', 'Temp. max');
    } catch (err) {
        console.warn('Errore recupero min/max da API history:', err);
    }
}

// 1. Al caricamento della pagina, controlla se i dati sono già nel localStorage
window.addEventListener('DOMContentLoaded', () => {
    const savedAppKey = localStorage.getItem('appKey');
    const savedApiKey = localStorage.getItem('apiKey');
    const savedMac = localStorage.getItem('mac');

    if (savedAppKey && savedApiKey && savedMac) {
        document.getElementById('appkey').value = savedAppKey;
        document.getElementById('apikey').value = savedApiKey;
        document.getElementById('mac').value = savedMac;

        // Passiamo false perché i dati sono già salvati
        avviaConnessione(savedAppKey, savedApiKey, savedMac, false);
    } else {
        console.log('Nessun dato salvato completo nel localStorage. In attesa di inserimento manuale.');
    }
});

// 2. Funzione collegata al click del pulsante "Connetti"
async function connetti() {
    const appKey = document.getElementById('appkey').value.trim();
    const apiKey = document.getElementById('apikey').value.trim();
    const mac = document.getElementById('mac').value.trim();

    if (!appKey || !apiKey || !mac) {
        alert('Compila tutti i campi!');
        return;
    }

    await avviaConnessione(appKey, apiKey, mac, true);
}

// 3. Prima connessione: verifica credenziali, salva, chiude pannello e avvia timer
async function avviaConnessione(appKey, apiKey, mac, salvaDati = false) {
    const status = document.getElementById('connect-status');
    status.textContent = 'Connessione...';

    const successo = await aggiornaDati(appKey, apiKey, mac);

    if (successo) {
        if (salvaDati) {
            localStorage.setItem('appKey', appKey);
            localStorage.setItem('apiKey', apiKey);
            localStorage.setItem('mac', mac);
            console.log('Credenziali salvate nel localStorage!');
        }

        // Chiude il pannello SOLO alla prima connessione riuscita
        if (pannello && pannello.tagName === 'DETAILS') {
            pannello.open = false;
        }

        // Avvia il timer che chiama SOLO aggiornaDati (snella e silenziosa)
        if (timerAggiornamento !== null) {
            clearInterval(timerAggiornamento);
        }

        timerAggiornamento = setInterval(() => {
            aggiornaDati(appKey, apiKey, mac);
        }, 60000);
    }
}

// 4. Funzione leggera eseguita ogni minuto: scarica e aggiorna solo i valori
async function aggiornaDati(appKey, apiKey, mac) {
    const status = document.getElementById('connect-status');

    const params = new URLSearchParams({
        application_key: appKey,
        api_key: apiKey,
        mac: mac,
        call_back: 'all',
        temp_unitid: '1',
        pressure_unitid: '3',
        rainfall_unitid: '12'
    });

    const url = 'https://api.ecowitt.net/api/v3/device/real_time?' + params;

    try {
        const response = await fetch(url);
        const json = await response.json();

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        if (Number(json.code) !== 0) {
            throw new Error(json.msg || 'Errore API');
        }

        const d = json.data;

        if (!d) {
            throw new Error('Risposta Ecowitt senza dati');
        }

        console.log(d);
        aggiornaDato(displayTemp,        d?.outdoor?.temperature?.value, '°C',   'Temperatura');
        aggiornaDato(displayHum,         d?.outdoor?.humidity?.value,    '%',    'Umidità');
        aggiornaDato(displayWindSpeed,   d?.wind?.wind_speed?.value,      'Km/h', 'Vel. vento');
        aggiornaDato(displayWindDir,     d?.wind?.wind_direction?.value,  '°',    'Dir. vento');
        aggiornaDato(displayWindGust,    d?.wind?.wind_gust?.value,       'Km/h', 'Raffic. vento');
        aggiornaDato(displayPressureRel, d?.pressure?.relative?.value,    'hPa',  'Press. rel.');
        aggiornaDato(displayPressureAbs, d?.pressure?.absolute?.value,    'hPa',  'Press. abs.');
        aggiornaDato(displayRainEvent,   d?.rainfall?.event?.value,       'mm',   'Rain event');
        aggiornaDato(displayRainDaily,   d?.rainfall?.daily?.value,       'mm',   'Rain daily');
        aggiornaDato(displayRainWeekly,  d?.rainfall?.weekly?.value,      'mm',   'Rain weekly');
        aggiornaDato(displayRainMonthly, d?.rainfall?.monthly?.value,     'mm',   'Rain monthly');
        aggiornaDato(displayRainYearly,  d?.rainfall?.yearly?.value,      'mm',   'Rain yearly');
        aggiornaDato(displayRainRate,    d?.rainfall?.rain_rate?.value,   'mm',   'Rain rate');
        aggiornaDato(displaySolar,       d?.solar_and_uvi?.solar?.value,  'W/m^2','solar');
        aggiornaDato(displayUVI,         d?.solar_and_uvi?.uvi?.value,    'UVI',  'UVI');
        aggiornaDato(displayBattery,     d?.battery?.sensor_array?.value, '',     'battery');

        await aggiornaMinMaxDaApi(appKey, apiKey, mac);

        status.textContent = 'ONLINE';
        status.style.setProperty('color', 'var(--success)');
        return true;

    } catch (error) {
        console.error(error);
        status.textContent = 'Errore connessione';
        status.style.setProperty('color', 'var(--danger)');

        // Mostra l'alert solo se non eravamo già connessi (evita popup ogni minuto se cade la rete)
        if (timerAggiornamento === null) {
            alert(error.message);
        }
        return false;
    }
}

// 5. Disconnessione completa
function disconnetti() {
    if (timerAggiornamento !== null) {
        clearInterval(timerAggiornamento);
        timerAggiornamento = null;
    }

    localStorage.removeItem('appKey');
    localStorage.removeItem('apiKey');
    localStorage.removeItem('mac');

    document.getElementById('appkey').value = '';
    document.getElementById('apikey').value = '';
    document.getElementById('mac').value = '';

    const status = document.getElementById('connect-status');
    status.textContent = 'OFFLINE';
    status.style.removeProperty('color');

    const valoriDefault = {
        displayTemp: '-- °C',
        displayHum: '-- %',
        displayWindSpeed: '-- Km/h',
        displayWindDir: '-- °',
        displayPressureRel: '-- hPa',
        displayPressureAbs: '-- hPa',
        displayRainEvent: '-- mm',
        displayRainDaily: '-- mm',
        displayRainWeekly: '-- mm',
        displayRainMonthly: '-- mm',
        displayRainYearly: '-- mm',
        displayTempMin: '-- °C',
        displayTempMax: '-- °C'
    };

    for (const [id, testoDefault] of Object.entries(valoriDefault)) {
        const el = document.getElementById(id);
        if (el) el.textContent = testoDefault;
    }

    if (pannello && pannello.tagName === 'DETAILS') {
        pannello.open = true;
    }
}
