// Verificación de solo lectura de los registros creados desde el navegador.
require('dotenv/config');
const mariadb = require('mariadb');

(async () => {
  const u = new URL(process.env.DATABASE_URL);
  const c = await mariadb.createConnection({
    host: u.hostname, port: Number(u.port || 3306),
    user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
    database: u.pathname.slice(1), allowPublicKeyRetrieval: true,
    // MySQL DATETIME almacena UTC por Prisma; no convertirlo como hora local.
    dateStrings: true,
  });
  try {
    const result = {
      ingredients: await c.query('SELECT id,name,isActive FROM ingredients WHERE name LIKE ?', ['QA-UI-20261204%']),
      stocks: await c.query('SELECT s.* FROM ingredient_stocks s JOIN ingredients i ON i.id=s.idIngredient WHERE i.name LIKE ?', ['QA-UI-20261204%']),
      products: await c.query('SELECT id,name,isActive FROM beverages WHERE name LIKE ?', ['QA-UI-20261204%']),
      recipes: await c.query('SELECT ri.* FROM recipe_items ri JOIN recipes r ON r.id=ri.idRecipe JOIN beverages b ON b.id=r.idBeverage WHERE b.name LIKE ?', ['QA-UI-20261204%']),
      staff: await c.query('SELECT id,name,isActive FROM usuarios WHERE correo=?', ['qa.ui.20261204@example.com']),
      movements: await c.query('SELECT m.* FROM inventory_movements m JOIN ingredients i ON i.id=m.idIngredient WHERE i.name LIKE ?', ['QA-UI-20261204%']),
      recentOrders: await c.query('SELECT id,status,createdAt FROM orders ORDER BY id DESC LIMIT 5'),
    };
    console.log(JSON.stringify(result, (_, v) => typeof v === 'bigint' ? Number(v) : v, 2));
  } finally {
    await c.end();
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
