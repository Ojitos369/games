// Tableros de Cerditos que se pueden elegir. Sin DOM: lo usan el servidor y el cliente.
export const BOARDS = [{ id: 'huella', name: 'Huella' }, { id: 'flor', name: 'Flor' }, { id: 'granja', name: 'Granja' }, { id: 'sendero', name: 'Sendero' }];
export const isBoard = (id) => BOARDS.some((board) => board.id === id);
