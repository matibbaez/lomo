import type { Book, LibraryEntry, ReadStatus } from "./types";

const cover = (isbn: string) => `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;

const mk = (id: string, title: string, author: string, isbn: string, status: ReadStatus): LibraryEntry => {
  const book: Book = { id: `mock:${id}`, title, author, isbn, coverUrl: cover(isbn) };
  return { book, status, favorite: false, addedAt: 0 };
};

/** Set mínimo que se muestra mientras la estantería está vacía. */
export const MOCK_LIBRARY: LibraryEntry[] = [
  mk("1", "Pedro Páramo", "Juan Rulfo", "9780802133908", "reading"),
  mk("2", "Ficciones", "Jorge Luis Borges", "9780802130303", "reading"),
  mk("3", "La ciudad y los perros", "Mario Vargas Llosa", "9788432217159", "want"),
  mk("4", "Rayuela", "Julio Cortázar", "9780394752846", "want"),
  mk("5", "El Aleph", "Jorge Luis Borges", "9780142437889", "want"),
  mk("6", "Cien años de soledad", "Gabriel García Márquez", "9780060883287", "read"),
  mk("7", "El túnel", "Ernesto Sabato", "9780140188745", "read"),
  mk("8", "La invención de Morel", "Adolfo Bioy Casares", "9780940322998", "read"),
];

/**
 * Catálogo fijo con portadas locales (/public/covers): carga instantánea, sin depender de la red.
 * Lo usan la landing y los sugeridos del onboarding.
 */
const local = (file: string, title: string, author: string): Book => ({
  id: `local:${file}`,
  title,
  author,
  coverUrl: `/covers/${file}.jpg`,
});

export const LOCAL_BOOKS = {
  hobbit: local("the-hobbit", "The Hobbit", "J.R.R. Tolkien"),
  anna: local("anna-karenina", "Anna Karenina", "Leo Tolstoy"),
  rayuela: local("rayuela", "Rayuela", "Julio Cortázar"),
  ficciones: local("ficciones", "Ficciones", "Jorge Luis Borges"),
  bestiario: local("bestiario", "Bestiario", "Julio Cortázar"),
  shining: local("the-shining", "The Shining", "Stephen King"),
  wuthering: local("wuthering-heights", "Wuthering Heights", "Emily Brontë"),
  crime: local("crime-and-punishment", "Crime and Punishment", "Fyodor Dostoevsky"),
  viejo: local("el-viejo-y-el-mar", "El viejo y el mar", "Ernest Hemingway"),
  orwell: local("1984", "1984", "George Orwell"),
  cien: local("cien-anos-de-soledad", "Cien años de soledad", "Gabriel García Márquez"),
  pedro: local("pedro-paramo", "Pedro Páramo", "Juan Rulfo"),
  principito: local("el-principito", "El principito", "Antoine de Saint-Exupéry"),
  tunel: local("el-tunel", "El túnel", "Ernesto Sabato"),
  it: local("it", "It", "Stephen King"),
  aleph: local("el-aleph", "El Aleph", "Jorge Luis Borges"),
  fahrenheit: local("fahrenheit-451", "Fahrenheit 451", "Ray Bradbury"),
} satisfies Record<string, Book>;

const L = LOCAL_BOOKS;

/** Sugeridos del onboarding (17): clásicos, terror, sci-fi y literatura argentina. */
export const SUGGESTED_BOOKS: Book[] = [
  L.cien, L.ficciones, L.rayuela, L.pedro,
  L.orwell, L.principito, L.crime, L.tunel,
  L.shining, L.it, L.fahrenheit, L.hobbit,
  L.aleph, L.bestiario, L.viejo, L.wuthering,
  L.anna,
];

/** Hero de la landing (la central es la que va al frente). */
export const LANDING_COVERS: Book[] = [L.hobbit, L.anna, L.rayuela, L.ficciones, L.bestiario];

/** Cinta de la landing: distintos a los del hero. */
export const LANDING_SHELF: Book[] = [
  L.shining, L.wuthering, L.crime, L.viejo, L.orwell, L.pedro,
  L.principito, L.cien, L.fahrenheit, L.tunel, L.it, L.aleph,
];
