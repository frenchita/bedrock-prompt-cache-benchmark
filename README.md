# Prompt caching en Amazon Bedrock

Prueba de Node.js con dos llamadas de control y dos con un punto de caché en el prefijo. Muestra tokens, latencia y costo estimado por llamada y compara el costo total de ambos pares.

## Requisitos

- Git, Node.js 22 o posterior, npm y Bash en Linux, macOS o WSL.
- Cuenta activa de AWS, credenciales disponibles para la cadena de proveedores del SDK y permiso `bedrock:InvokeModel`. Con el perfil de inferencia US del ejemplo, la política de IAM y las restricciones de la organización deben permitir el uso del perfil y de sus modelos en las regiones de destino.
- Acceso a Claude Sonnet 4.5 o a otro modelo compatible con Converse y con caché en bloques `system`. Si tu cuenta todavía no tiene acceso a Anthropic, completá su habilitación antes de correr el script.

## Instalación

1. Cloná el repositorio y entrá a la carpeta:

```bash
git clone https://github.com/frenchita/bedrock-prompt-cache-benchmark.git
cd bedrock-prompt-cache-benchmark
```

2. Instalá la dependencia:

```bash
npm install
```

3. Prepará la configuración local. Si ya existe `.env`, editá el que tenés en lugar de copiarlo encima:

```bash
cp .env.example .env
```

## Configuración

| Variable | Qué valor usar |
| --- | --- |
| `AWS_REGION` | Región de origen habilitada para el modelo o perfil. El ejemplo usa `us-east-1`. |
| `BEDROCK_MODEL_ID` | Identificador que admite Converse. El valor de ejemplo corresponde al perfil de inferencia US de Claude Sonnet 4.5. |
| `PRICE_INPUT` | Precio por millón de tokens de entrada normal, en USD. |
| `PRICE_OUTPUT` | Precio por millón de tokens de salida, en USD. |
| `PRICE_CACHE_WRITE` | Precio por millón de tokens escritos en caché, en USD, para el TTL predeterminado del modelo. |
| `PRICE_CACHE_READ` | Precio por millón de tokens leídos de caché, en USD. |

Sacá los cuatro precios de la tabla de AWS para el modelo, región y modalidad de inferencia que vas a usar. Si figura otra unidad, convertí a USD por millón de tokens. Usá punto decimal, sin símbolo de moneda. El comando carga `.env` con Node.js; si ya tenés alguna de estas variables exportada, el entorno tiene prioridad. Las credenciales van en tu sesión, perfil o rol, no en `.env`.

## Ejecutar y verificar

```bash
npm start
```

Se ejecutan cuatro invocaciones facturables. La tabla muestra los tokens normales de entrada y salida, los contadores `write` y `read`, `clientMs` (latencia observada hasta recibir la respuesta), `bedrockMs` (si Bedrock la reporta) y el costo estimado en USD. Las filas `baseline-1` y `baseline-2` no deben registrar caché; `cache-write` debe mostrar una escritura y `cache-read` una lectura. Se imprimen los totales de costo para cada par y la latencia de la segunda pregunta con y sin caché.

Última línea esperada:

```text
OK: cache write and read confirmed
```

El script devuelve un código de salida distinto de cero si falla una llamada o si los contadores no confirman el resultado. Un hit no garantiza que la latencia baje en una muestra de cuatro llamadas; repetí con tráfico representativo antes de decidir.

## Estructura

```text
.
├── .env.example    # Región, modelo y campos para completar las tarifas
├── .gitignore      # Excluye dependencias, configuración local y logs de npm
├── benchmark.mjs   # Ejecuta y verifica la comparación
├── package.json    # Script de ejecución, versión mínima de Node.js y SDK
└── README.md       # Instalación, configuración y diagnóstico
```

El script no crea recursos persistentes en AWS. Puede dejar un prefijo en caché hasta que venza el TTL; no hay infraestructura que borrar.

## Solución de problemas

- `Missing or invalid price: PRICE_INPUT`: completá las cuatro tarifas en `.env` con números no negativos. Revisá también si el entorno está sobreescribiendo algún valor.
- `CredentialsProviderError: Could not load credentials from any providers`: iniciá sesión en tu perfil o usá un entorno con un rol de AWS configurado.
- `AccessDeniedException`: comprobá acceso al modelo, permiso de invocación y, si usás un perfil entre regiones, las restricciones en las regiones de destino.
- `ValidationException`: verificá que el identificador esté disponible en la región de origen y que el modelo permita `cachePoint` en `system`. Para el ejemplo, usá el perfil provisto en vez del ID del modelo base.
- `Cache test failed: expected no baseline cache usage, then a write and a read.`: revisá los contadores de la tabla, restaurá el prefijo original si lo acortaste y comprobá que el modelo acepte este tipo de checkpoint.

## Licencia

Dominio público ([The Unlicense](https://unlicense.org)). Podés usar, copiar, modificar, distribuir y vender este código, para lo que quieras, sin pedir permiso y sin nombrar al autor. Ver [LICENSE](LICENSE).

---

📖 Tutorial completo: https://danielsegovia.com/tutoriales/prompt-caching-en-amazon-bedrock/
