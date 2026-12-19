# destinoteca (copia parcial)

Código copiado de [destinoteca](https://github.com/oierlauzi/destinoteca)
(`src/lib`, licencia MIT, ver `LICENSE`), con la misma estructura de carpetas
para que sus importaciones relativas sigan valiendo. Solo está lo que necesitan
los paneles electromagnéticos de PAGE Ibérica de Cercanías Madrid (andén de una
vía, andén de dos vías, vestíbulo de 2 y 4 líneas).

Cambios respecto al original:

- `replicas/page-iberica-electromagneticos/parts.ts`: `cercaniasRoundel` no
  dibuja el logotipo de Cercanías (marca de Renfe); `ledWindow` desplaza
  siempre el texto (entra por la derecha y sale por la izquierda).
- `replicas/page-iberica-electromagneticos/live.ts`: la fila LED se desplaza
  aunque el texto quepa.
- `replicas/page-iberica-vestibulo/presenter.ts`: la fila LED muestra los
  avisos del display.

Añadido después (destinoteca `5dbf194`, 15/12/2026): el teleindicador de andén
de MP Electronics para ADIF con reloj de agujas (`replicas/mp-electronics-adif-anden`,
con `festina-adif`, `clock-hands.ts` y lo que usan de `mp-electronics-adif`).
Cambios: la esfera no lleva la marca de Festina ni la de MP Electronics, el
cartel no lleva la placa de MP Electronics y `mp-electronics-adif/adif-logo.ts`
no dibuja el logotipo de ADIF (marcas registradas).

`railboard.ts` (propio de railboard) traduce los trenes de railboard al modelo
de datos de destinoteca (`BoardSnapshot`).
