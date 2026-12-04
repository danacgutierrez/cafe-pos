-- Gestión de personal (HU 4 · Administrador): datos de contacto, estado
-- activo/inactivo, último acceso, cambio de contraseña temporal e invalidación
-- inmediata de sesiones mediante tokenVersion.
ALTER TABLE `usuarios`
    ADD COLUMN `name` VARCHAR(120) NULL,
    ADD COLUMN `phone` VARCHAR(20) NULL,
    ADD COLUMN `isActive` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `lastLoginAt` DATETIME(3) NULL,
    ADD COLUMN `mustChangePassword` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `tokenVersion` INTEGER NOT NULL DEFAULT 0;
