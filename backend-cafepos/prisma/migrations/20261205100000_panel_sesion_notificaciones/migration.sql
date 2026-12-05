-- Panel administrativo: recuperar acceso y notificaciones leídas.

-- Tokens de un solo uso para restablecer la contraseña (vencen en 1 hora).
CREATE TABLE `password_reset_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `idUser` INTEGER NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `password_reset_tokens_tokenHash_key`(`tokenHash`),
    INDEX `password_reset_tokens_idUser_idx`(`idUser`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_idUser_fkey`
    FOREIGN KEY (`idUser`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Qué notificaciones del panel ya leyó cada persona.
CREATE TABLE `notification_reads` (
    `idUser` INTEGER NOT NULL,
    `idNotification` INTEGER NOT NULL,
    `readAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`idUser`, `idNotification`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `notification_reads` ADD CONSTRAINT `notification_reads_idUser_fkey`
    FOREIGN KEY (`idUser`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
