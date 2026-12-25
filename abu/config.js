/*
  Árbol de la familia — configuración
  ------------------------------------
  Para cada persona pon su vídeo de YouTube en "video".
  Vale el enlace entero (https://www.youtube.com/shorts/XXXX, https://youtu.be/XXXX,
  https://www.youtube.com/watch?v=XXXX) o solo el código (XXXX).
  Si lo dejas vacío ('') sale un mensaje de "Muy pronto".
  Con "foto" en lugar de "video" se enseña una foto (se puede ampliar con dos dedos).
*/
window.ARBOL = {
  familia: 'Familia Farfán Vega',

  personas: {
    // Arriba del todo
    'juan-salvori': { nombre: 'Juan y Salvori', etiqueta: 'Juan y\nSalvori', foto: 'img/familia.webp' },

    // Hijos (fila grande)
    'belen':  { nombre: 'Belén',  video: 'https://youtube.com/shorts/GBJejzmkuQI' },
    'juanma': { nombre: 'Juanma', video: 'https://youtube.com/shorts/xbuOlNulHuk' },
    'carlos': { nombre: 'Carlos', video: 'https://youtube.com/shorts/1gor8ctbwhc' },

    // Parejas (fila del medio)
    'tomas': { nombre: 'Tomás', video: 'https://youtube.com/shorts/9nSEXkYTQyg' },
    'mari':  { nombre: 'Mari',  video: 'https://youtube.com/shorts/5zuEPGnf7eY' },
    'espe':  { nombre: 'Espe',  video: 'https://youtube.com/shorts/pujl6n3E-5k' },

    // Nietos (fila de abajo, de izquierda a derecha)
    'jaime':         { nombre: 'Jaime',   video: 'https://youtube.com/shorts/EoCPJDXP330' },
    'paola':         { nombre: 'Paola',   video: 'https://youtube.com/shorts/KPSiE-TXAn8' },
    'aitana':        { nombre: 'Aitana',  video: 'https://youtube.com/shorts/T8QriOWLLq0' },
    'carlos-nieto':  { nombre: 'Carlos',  video: 'https://youtube.com/shorts/W-g8ct4-blk' },
    'espe-nieta':    { nombre: 'Espe',    video: 'https://youtube.com/shorts/zvz0kur6j50' },
    'julieta':       { nombre: 'Julieta', video: 'https://youtube.com/shorts/p0_y9cbQqXw' },
  },
};
