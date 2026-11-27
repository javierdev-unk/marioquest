/**
 * MarioQuiz — Banco de preguntas
 *
 * Cada tema tiene preguntas etiquetadas por dificultad. La interfaz elige
 * una pregunta del tema seleccionado en el panel inicial y, si hay
 * suficientes preguntas de ese nivel, también respeta la dificultad.
 *
 * Formato: { q, options: [4], answer: índice (0-3), level: "Básico" | ... }
 */

window.QuizBank = {
    "Bases de datos": [
        {
            q: "¿Qué significa la sigla SQL?",
            options: ["Structured Query Language", "Simple Query Language", "Structured Question Logic", "System Query Library"],
            answer: 0,
            level: "Básico"
        },
        {
            q: "¿Cuál es la unidad básica de almacenamiento en una base de datos relacional?",
            options: ["El archivo", "La tabla", "El párrafo", "La carpeta"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Qué comando SQL se usa para recuperar datos de una tabla?",
            options: ["INSERT", "UPDATE", "SELECT", "DELETE"],
            answer: 2,
            level: "Básico"
        },
        {
            q: "¿Qué es una clave primaria?",
            options: ["Un campo que puede repetirse", "Un identificador único de cada registro", "Una contraseña de administrador", "Un índice opcional"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué cláusula SQL filtra filas antes de agruparlas?",
            options: ["HAVING", "WHERE", "ORDER BY", "LIMIT"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué propiedad garantiza la atomicidad en una transacción?",
            options: ["Todas las operaciones se completan o ninguna", "La transacción siempre es rápida", "Los datos se comprimen", "Solo un usuario puede conectarse"],
            answer: 0,
            level: "Avanzado"
        },
        {
            q: "¿Qué es una clave foránea?",
            options: ["Un campo que referencia otra tabla", "Una clave cifrada", "El identificador del servidor", "Un tipo de índice temporal"],
            answer: 0,
            level: "Intermedio"
        },
        {
            q: "¿Qué comando crea una nueva tabla en SQL?",
            options: ["MAKE TABLE", "CREATE TABLE", "NEW TABLE", "ADD TABLE"],
            answer: 1,
            level: "Básico"
        }
    ],
    "Matemáticas": [
        {
            q: "¿Cuánto es 7 × 8?",
            options: ["54", "56", "63", "64"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Cómo se llama el resultado de dividir?",
            options: ["Producto", "Suma", "Cociente", "Resto"],
            answer: 2,
            level: "Básico"
        },
        {
            q: "¿Cuál es el valor de π redondeado a dos decimales?",
            options: ["3,14", "3,41", "2,71", "4,13"],
            answer: 0,
            level: "Básico"
        },
        {
            q: "Si un ángulo mide 90°, ¿cómo se clasifica?",
            options: ["Agudo", "Llano", "Recto", "Obtuso"],
            answer: 2,
            level: "Intermedio"
        },
        {
            q: "¿Cuál es la pendiente de la recta y = 3x + 2?",
            options: ["2", "3", "5", "−2"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué es la mediana de un conjunto de datos?",
            options: ["El valor más repetido", "El valor central ordenado", "La diferencia entre máximo y mínimo", "La suma dividida entre la cantidad"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Cuánto vale la derivada de x² respecto a x?",
            options: ["x", "2x", "x²", "2"],
            answer: 1,
            level: "Avanzado"
        },
        {
            q: "En un triángulo rectángulo, ¿qué teorema relaciona los lados?",
            options: ["Pitágoras", "Tales", "Euler", "Fermat"],
            answer: 0,
            level: "Avanzado"
        }
    ],
    "Ciencias naturales": [
        {
            q: "¿Qué gas necesitan las plantas para la fotosíntesis?",
            options: ["Oxígeno", "Nitrógeno", "Dióxido de carbono", "Hidrógeno"],
            answer: 2,
            level: "Básico"
        },
        {
            q: "¿Cuál es la unidad básica de la vida?",
            options: ["La célula", "El órgano", "El tejido", "El organismo"],
            answer: 0,
            level: "Básico"
        },
        {
            q: "¿Qué parte del cuerpo bombea la sangre?",
            options: ["El pulmón", "El corazón", "El hígado", "El riñón"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Cómo se llama el proceso por el cual el agua pasa de líquido a gas?",
            options: ["Condensación", "Solidificación", "Evaporación", "Fusión"],
            answer: 2,
            level: "Intermedio"
        },
        {
            q: "¿Qué orgánulo produce la mayor parte de la energía de la célula?",
            options: ["El ribosoma", "La mitocondria", "El núcleo", "El aparato de Golgi"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué fuerza mantiene a los planetas en órbita alrededor del Sol?",
            options: ["La gravedad", "El magnetismo", "La fricción", "La presión"],
            answer: 0,
            level: "Intermedio"
        },
        {
            q: "¿Qué molécula transporta la información genética?",
            options: ["ARN", "ADN", "ATP", "Glucosa"],
            answer: 1,
            level: "Avanzado"
        },
        {
            q: "¿Cómo se denomina la capa externa de la Tierra donde vivimos?",
            options: ["Manto", "Núcleo", "Corteza", "Atmósfera"],
            answer: 2,
            level: "Avanzado"
        }
    ],
    "Historia": [
        {
            q: "¿En qué año comenzó la Segunda Guerra Mundial?",
            options: ["1914", "1939", "1945", "1950"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Quién fue el primer presidente de los Estados Unidos?",
            options: ["Thomas Jefferson", "George Washington", "Abraham Lincoln", "John Adams"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Qué civilización construyó Machu Picchu?",
            options: ["Azteca", "Maya", "Inca", "Olmeca"],
            answer: 2,
            level: "Básico"
        },
        {
            q: "¿Cómo se llama el tratado que puso fin a la Primera Guerra Mundial?",
            options: ["Versalles", "Utrecht", "Paris", "Viena"],
            answer: 0,
            level: "Intermedio"
        },
        {
            q: "¿Qué evento marcó el inicio de la Revolución francesa?",
            options: ["La Batalla de Waterloo", "La toma de la Bastilla", "La firma de la Constitución", "La coronación de Napoleón"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué emperador mandó construir la Gran Muralla China?",
            options: ["Qin Shi Huang", "Han Wudi", "Tang Taizong", "Kublai Khan"],
            answer: 0,
            level: "Avanzado"
        },
        {
            q: "¿En qué siglo ocurrió la Revolución industrial?",
            options: ["XVII", "XVIII", "XIX", "XX"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué imperio gobernó gran parte del mundo conocido durante la Pax Romana?",
            options: ["El imperio persa", "El imperio romano", "El imperio bizantino", "El imperio mongol"],
            answer: 1,
            level: "Avanzado"
        }
    ],
    "Lengua y literatura": [
        {
            q: "¿Qué es un sustantivo?",
            options: ["Una acción", "Una persona, lugar o cosa", "Una cualidad", "Una conjunción"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Cómo se llama la palabra que expresa una acción?",
            options: ["Verbo", "Adjetivo", "Sustantivo", "Adverbio"],
            answer: 0,
            level: "Básico"
        },
        {
            q: "¿Quién escribió «Don Quijote de la Mancha»?",
            options: ["Lope de Vega", "Miguel de Cervantes", "Garcilaso de la Vega", "Francisco de Quevedo"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Qué es una metáfora?",
            options: ["Una comparación directa con «como»", "Una comparación indirecta", "Una repetición de sonidos", "Una exageración"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué tipo de texto narra hechos imaginarios?",
            options: ["Texto expositivo", "Texto argumentativo", "Texto narrativo de ficción", "Texto instructivo"],
            answer: 2,
            level: "Intermedio"
        },
        {
            q: "¿Qué función cumple el punto y coma?",
            options: ["Separar ideas con cierta relación", "Cerrar una pregunta", "Introducir una cita", "Indicar una pausa breve"],
            answer: 0,
            level: "Intermedio"
        },
        {
            q: "¿Cómo se denomina el poema épico más antiguo de la literatura española?",
            options: ["El Cantar de mio Cid", "La Celestina", "Las jornadas", "El Poema del Cid"],
            answer: 0,
            level: "Avanzado"
        },
        {
            q: "¿Qué es la ironía?",
            options: ["Decir lo contrario de lo que se piensa con intención", "Repetir una palabra", "Usar una hipérbole", "Cambiar de tema"],
            answer: 0,
            level: "Avanzado"
        }
    ],
    "Programación": [
        {
            q: "¿Qué es una variable?",
            options: ["Un espacio para guardar un valor", "Una instrucción condicional", "Un tipo de bucle", "Un archivo ejecutable"],
            answer: 0,
            level: "Básico"
        },
        {
            q: "¿Qué significa HTML?",
            options: ["Hyper Text Markup Language", "High Text Markup Language", "Hyper Transfer Markup Language", "Home Text Markup Language"],
            answer: 0,
            level: "Básico"
        },
        {
            q: "¿Cuál es el resultado de 5 % 2 en la mayoría de los lenguajes?",
            options: ["2", "2.5", "1", "0"],
            answer: 2,
            level: "Básico"
        },
        {
            q: "¿Qué estructura repite una instrucción mientras se cumpla una condición?",
            options: ["if", "while", "return", "class"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué es una función?",
            options: ["Un bloque reutilizable de código", "Un tipo de dato primitivo", "Una variable global", "Un error de sintaxis"],
            answer: 0,
            level: "Intermedio"
        },
        {
            q: "¿Qué método de HTTP se usa normalmente para crear un recurso?",
            options: ["GET", "POST", "PUT", "DELETE"],
            answer: 1,
            level: "Intermedio"
        },
        {
            q: "¿Qué es la recursión?",
            options: ["Una función que se llama a sí misma", "Un bucle infinito", "Una clase abstracta", "Un tipo de excepción"],
            answer: 0,
            level: "Avanzado"
        },
        {
            q: "¿Cuál es la complejidad de una búsqueda binaria?",
            options: ["O(n)", "O(n²)", "O(log n)", "O(1)"],
            answer: 2,
            level: "Avanzado"
        }
    ],
    "Personalizado": [
        {
            q: "¿Qué permite aprender de los errores durante la práctica?",
            options: ["Repetir sin analizar", "Revisar qué falló y probar de nuevo", "Evitar practicar", "Cambiar de tema siempre"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Cuál es una buena forma de repasar un tema nuevo?",
            options: ["Leer una vez y no volver", "Explicarlo con tus propias palabras", "Memorizar sin entender", "Copiar sin practicar"],
            answer: 1,
            level: "Básico"
        },
        {
            q: "¿Qué ayuda a resolver un problema complejo?",
            options: ["Dividirlo en partes pequeñas", "Improvisar sin plan", "Ignorar los datos", "Apresurarse"],
            answer: 0,
            level: "Intermedio"
        },
        {
            q: "¿Qué es la práctica espaciada?",
            options: ["Estudiar todo en un solo día", "Repasar en intervalos a lo largo del tiempo", "Estudiar solo antes del examen", "Repetir sin descanso"],
            answer: 1,
            level: "Intermedio"
        }
    ]
};
