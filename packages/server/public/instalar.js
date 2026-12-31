// Deixa o site instalável e com uma página própria para quando não há conexão.
navigator.serviceWorker?.register('/sw.js').catch(() => {})
