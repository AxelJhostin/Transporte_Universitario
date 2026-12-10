import {crearAleatorio} from "./aleatorio";

interface RecursoReporte {
    id: string;
    cupo: number;
}

export const RUTAS_REPORTE: RecursoReporte[] = [
    {id: "RUTA-MANTA", cupo: 40},
    {id: "RUTA-ROCAFUERTE", cupo: 5},
    {id: "RUTA-JIPIJAPA", cupo: 0}
];

export function calcularReporteA(nombreSistema: string, n: number, rutas = RUTAS_REPORTE) {
    const r = crearAleatorio(nombreSistema);
    const recursos = rutas.map((ruta) => ({
        id: ruta.id,
        solicitadas: 0,
        atendidas: 0,
        rechazadas: 0,
        diasSobredemanda: 0
    }));

    for (let dia = 0; dia < n; dia++) {
        for (let i = 0; i < rutas.length; i++) {
            const k = Math.floor(r() * 8);
            let demanda = 0;
            for (let solicitud = 0; solicitud < k; solicitud++) {
                demanda += 1 + Math.floor(r() * 6);
            }

            const cupo = rutas[i].cupo;
            recursos[i].solicitadas += demanda;
            recursos[i].atendidas += Math.min(demanda, cupo);
            recursos[i].rechazadas += Math.max(demanda - cupo, 0);
            if (demanda > cupo) recursos[i].diasSobredemanda++;
        }
    }

    return {registros: n, recursos};
}
