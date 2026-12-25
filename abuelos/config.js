/*
  Árbol de la familia — configuración
  ------------------------------------
  Para cada persona pon su vídeo de YouTube en "video".
  Vale el enlace entero (https://www.youtube.com/shorts/XXXX, https://youtu.be/XXXX,
  https://www.youtube.com/watch?v=XXXX) o solo el código (XXXX).
  Si lo dejas vacío ('') se usa "videoPorDefecto".
*/
window.ARBOL = {
  familia: 'Familia Farfán Vega',
  videoPorDefecto: 'https://www.youtube.com/shorts/NIG_OKLZkpU',

  personas: {
    // Arriba del todo
    'juan-salvori': { nombre: 'Juan y Salvori', etiqueta: 'Juan y\nSalvori', video: '' },

    // Hijos (fila grande)
    'belen':  { nombre: 'Belén',  video: '' },
    'juanma': { nombre: 'Juanma', video: '' },
    'carlos': { nombre: 'Carlos', video: '' },

    // Parejas (fila del medio)
    'tomas': { nombre: 'Tomás', video: '' },
    'mari':  { nombre: 'Mari',  video: '' },
    'espe':  { nombre: 'Espe',  video: '' },

    // Nietos (fila de abajo, de izquierda a derecha)
    'jaime':         { nombre: 'Jaime',   video: '' },
    'paola':         { nombre: 'Paola',   video: '' },
    'aitana':        { nombre: 'Aitana',  video: '' },
    'carlos-nieto':  { nombre: 'Carlos',  video: '' },
    'espe-nieta':    { nombre: 'Espe',    video: '' },
    'julieta':       { nombre: 'Julieta', video: '' },
  },
};
