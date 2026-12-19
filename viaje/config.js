/* ==========================================================================
   CONFIGURACIÓN DEL WRAPPED DE VIAJES
   Todo lo que hay que cambiar está aquí. El orden de los viajes da igual:
   se ordenan solos por fecha. Fechas en formato AAAA-MM-DD.
   ========================================================================== */
window.VIAJE = {
  // Nombre completo (tarjeta de embarque) y nombre corto (portada)
  nombre: 'Megan June Love Foley',
  nombreCorto: 'Megan',

  // Fecha en la que empezasteis (AAAA-MM-DD)
  inicio: '2023-11-24',

  // Siempre salís desde aquí
  origen: { ciudad: 'Málaga', codigo: 'AGP', lat: 36.6749, lon: -4.4991 },

  // transporte: 'coche' para los viajes por carretera (por defecto, avión)
  // desde: 'COD' si el viaje empieza en la parada anterior (p. ej. Sofía → Zagreb)
  viajes: [
    {
      ciudad: 'Lisboa', pais: 'Portugal', bandera: '🇵🇹', codigo: 'LIS',
      lat: 38.7223, lon: -9.1393, ida: '2024-05-06', vuelta: '2024-05-08',
      transporte: 'coche', kmCarretera: 660, horasCarretera: 6.5, // por trayecto, aproximado
      color: '#ff6fb1',
    },
    {
      ciudad: 'Sofía', pais: 'Bulgaria', bandera: '🇧🇬', codigo: 'SOF',
      lat: 42.6967, lon: 23.4114, ida: '2024-07-19', vuelta: '2024-07-22',
      color: '#3ee0c5',
    },
    {
      ciudad: 'Zagreb', pais: 'Croacia', bandera: '🇭🇷', codigo: 'ZAG',
      lat: 45.7429, lon: 16.0688, ida: '2024-07-22', vuelta: '2024-07-28',
      desde: 'SOF', color: '#ff5a5f',
    },
    {
      ciudad: 'Bucarest', pais: 'Rumanía', bandera: '🇷🇴', codigo: 'OTP',
      lat: 44.5711, lon: 26.085, ida: '2025-01-31', vuelta: '2025-02-04',
      color: '#9b7bff',
    },
    {
      ciudad: 'Gran Canaria', pais: 'España', bandera: '🇪🇸', codigo: 'LPA',
      lat: 27.9319, lon: -15.3866, ida: '2025-03-28', vuelta: '2025-04-01',
      color: '#22d3ee',
    },
    {
      ciudad: 'Londres', pais: 'Reino Unido', bandera: '🇬🇧', codigo: 'STN',
      lat: 51.886, lon: 0.2389, ida: '2025-09-12', vuelta: '2025-09-15',
      color: '#5ab0ff',
    },
    {
      ciudad: 'Rabat', pais: 'Marruecos', bandera: '🇲🇦', codigo: 'RBA',
      lat: 34.0515, lon: -6.7515, ida: '2025-12-20', vuelta: '2025-12-23',
      color: '#ffa94d',
    },
    {
      ciudad: 'Tenerife', pais: 'España', bandera: '🇪🇸', codigo: 'TFN', // ¿Norte (TFN) o Sur (TFS)?
      lat: 28.4827, lon: -16.3415, ida: '2026-03-27', vuelta: '2026-03-30',
      color: '#7cf29a',
    },
    {
      ciudad: 'Londres', pais: 'Reino Unido', bandera: '🇬🇧', codigo: 'STN',
      lat: 51.886, lon: 0.2389, ida: '2026-11-19', vuelta: '2026-11-22',
      color: '#c084fc',
    },
  ],

  // EL VIAJE SORPRESA (se desvela rascando)
  sorpresa: {
    ciudad: 'Gdańsk', pais: 'Polonia', bandera: '🇵🇱', codigo: 'GDN',
    lat: 54.3776, lon: 18.4662,
    salida: '2027-01-29T10:55:00', regreso: '2027-02-01T15:55:00',
    color: '#ffd84d',
  },

  // Mensaje final (debajo de la tarjeta de embarque)
  mensajeFinal: 'Lo mejor de cada destino siempre ha sido ir contigo. Prepara la maleta.',

  // Canción opcional, p. ej. 'cancion.mp3' (sonará al tocar la portada). null = sin música
  musica: null,
};
