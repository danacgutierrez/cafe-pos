import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Validador de grupo: dos campos deben tener el mismo valor (contraseña y "repítela"). */
export function iguales(a: string, b: string): ValidatorFn {
  return (grupo: AbstractControl): ValidationErrors | null =>
    grupo.get(a)?.value === grupo.get(b)?.value ? null : { distintas: true };
}

/** Número con a lo más `n` decimales (los DTO usan maxDecimalPlaces). */
export function maxDecimales(n: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const v = control.value;
    if (v === null || v === undefined || v === '') return null;
    const [, dec = ''] = String(v).split('.');
    return dec.length <= n ? null : { maxDecimales: { n } };
  };
}

/** Texto que no es solo espacios. */
export function noVacio(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim() === '' ? { required: true } : null;
}
