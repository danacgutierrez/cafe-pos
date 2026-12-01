-- Panel administrativo (avance 4): el formulario de producto guarda una
-- descripción y la URL de su imagen. Las bebidas existentes quedan con
-- descripción vacía y sin imagen.
ALTER TABLE `beverages`
    ADD COLUMN `description` VARCHAR(500) NOT NULL DEFAULT '',
    ADD COLUMN `imageUrl` VARCHAR(500) NULL;
