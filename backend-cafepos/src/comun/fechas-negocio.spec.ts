import { BadRequestException } from '@nestjs/common';
import { fechaDelNegocio, inicioDiaNegocio, siguienteDiaNegocio } from './fechas-negocio';

describe('Días del negocio en Sonora, independientes del TZ del servidor', () => {
    it('no desplaza al día anterior el inicio de un filtro YYYY-MM-DD', () => {
        expect(inicioDiaNegocio('2026-12-04').toISOString()).toBe('2026-12-04T07:00:00.000Z');
        expect(siguienteDiaNegocio('2026-12-04').toISOString()).toBe('2026-12-05T07:00:00.000Z');
    });
    it('incluye la tarde local aunque el instante UTC pertenezca al día siguiente', () => {
        expect(fechaDelNegocio(new Date('2026-12-05T06:59:59.999Z'))).toBe('2026-12-04');
        expect(fechaDelNegocio(new Date('2026-12-05T07:00:00Z'))).toBe('2026-12-05');
    });
    it('maneja fin de mes y año bisiesto', () => {
        expect(siguienteDiaNegocio('2024-02-29').toISOString()).toBe('2024-03-01T07:00:00.000Z');
        expect(siguienteDiaNegocio('2026-12-31').toISOString()).toBe('2027-01-01T07:00:00.000Z');
    });
    it.each(['2026-02-29', '2026-02-30', '2026-13-01', '04/12/2026', '2026-12-04T00:00:00Z'])('rechaza fecha inválida %s', fecha => {
        expect(() => inicioDiaNegocio(fecha)).toThrow(BadRequestException);
    });
});
