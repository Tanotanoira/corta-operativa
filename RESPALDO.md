# Respaldo de la Base Operativa

Todo lo que se carga (en la app o a mano en Sheets) vive en la **Base Operativa** de Google Sheets. Para que nada se pierda ni dependa de Claude, de la app o de una sola cuenta, hay **tres capas**:

| Capa | Qué guarda | Cada cuánto | Dónde | Quién lo ve |
|---|---|---|---|---|
| Historial de versiones de Google | Cada cambio de cada celda | Siempre | Sheets → Archivo → Historial de versiones | Quien tenga acceso a la Base |
| Copia diaria en Drive | La Base entera (fórmulas, formatos, pestañas ocultas). Se guardan 90 copias | Todos los días a las 4 | Carpeta **"Respaldos de la Base"**, junto a la Base | Solo Tano |
| Respaldo en GitHub | Cada pestaña en CSV + links, el staff de cada show y el texto de cada hoja de ruta. Cada respaldo es un commit (historial completo) | Cada 6 horas | Repo privado **Tanotanoira/corta-respaldos** | Quien tenga acceso a ese repo |

Además, la app nunca borra: eliminar una fecha o gira la pasa a la pestaña **"Eliminados"** con todos sus datos y links, y borrar un posteo lo deja como **Cancelado**. Cada cambio hecho desde la app queda en **"Historial app"**.

## Activarlo (una sola vez)

1. **Tano**, en la Base: menú **Corta → Respaldo: activar**. Eso:
   - deja programada la copia diaria en Drive y hace la primera,
   - muestra una **clave** (RESPALDO_TOKEN). No la compartas por chat.
2. **Crear el repo privado** `corta-respaldos` en la cuenta de Tano: GitHub → New repository → nombre `corta-respaldos` → **Private** → tildá "Add a README" → Create.
3. **Clave para que GitHub escriba en ese repo** (deploy key). Desde una terminal con `gh` instalado y con sesión en GitHub (el agente de Tano lo puede hacer):
   ```bash
   ssh-keygen -t ed25519 -N "" -C respaldo-corta -f /tmp/respaldo_corta
   gh repo deploy-key add /tmp/respaldo_corta.pub -R Tanotanoira/corta-respaldos -t "Respaldo desde corta-operativa" -w
   gh secret set RESPALDO_DEPLOY_KEY -R Tanotanoira/corta-operativa < /tmp/respaldo_corta
   rm /tmp/respaldo_corta /tmp/respaldo_corta.pub
   ```
   Sin terminal: en **corta-respaldos** → Settings → Deploy keys → Add deploy key (pegá la clave **pública**, tildá **Allow write access**), y en **corta-operativa** → Settings → Secrets and variables → Actions → New repository secret `RESPALDO_DEPLOY_KEY` con la clave **privada**.
4. En **corta-operativa** → Settings → Secrets and variables → Actions → New repository secret: nombre `RESPALDO_TOKEN`, valor la clave del paso 1.
5. Probarlo: **Actions → Respaldo → Run workflow**. En un minuto tiene que aparecer un commit en corta-respaldos. Si falla, el error dice por qué (clave mal cargada, Google caído…). Si algo vino incompleto, **no pisa** el respaldo anterior.

## Recuperar

- **Un dato puntual que alguien cambió o borró a mano**: en la Base, Archivo → Historial de versiones, o la pestaña "Historial app" (dice quién, cuándo y el valor anterior).
- **Una fecha o gira eliminada desde la app**: pestaña "Eliminados" → la columna "Fila completa" tiene todos sus datos y los links a sus archivos (siguen en Drive).
- **La Base entera dañada**: abrí la última copia buena en Drive ("Respaldos de la Base") → Archivo → Hacer una copia. Para que la app y el script la usen, hay que cambiar el ID de la Base en el script (`BASE_ID` en Personas.js); mejor pedírselo a un agente con este archivo a mano.
- **Sin Google** (o para leer desde cualquier lado): en corta-respaldos, `hojas/*.csv` se abren con Excel o Sheets. Para ver cómo estaba algo en otra fecha, abrí el archivo y tocá **History**.

## Qué no entra (todavía)

- Las **liquidaciones** y las **planillas de gastos** de cada road manager son archivos aparte en Drive: tienen su propio historial de versiones, pero no van en la copia diaria ni en GitHub. Se pueden sumar si hace falta.
- Las **imágenes** de posteos y fotos de tickets quedan en sus carpetas de Drive (en GitHub va el link).

Datos sensibles: corta-respaldos tiene DNI y nacimiento del staff (pestaña "Base de staff") y montos. Tiene que seguir **privado** y con la menor cantidad de gente posible.
