require('dotenv/config');
// Se evalúa antes de importar AppModule: ninguna ruta usa stubs.
process.env.PANEL_STUBS = 'false';
process.env.JWT_SECRET ||= 'admin-integration-tests-only';
