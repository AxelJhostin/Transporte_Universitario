import {parentPort, workerData} from "node:worker_threads";
import {calcularReporteA} from "./reporte";

const {nombreSistema, n, rutas} = workerData as {
    nombreSistema: string;
    n: number;
    rutas: {id: string; cupo: number}[];
};

parentPort?.postMessage(calcularReporteA(nombreSistema, n, rutas));
