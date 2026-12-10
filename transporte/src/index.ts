import express, {Request, Response, ErrorRequestHandler} from "express";
import {randomUUID} from "node:crypto";
import {Worker} from "node:worker_threads";
import path from "node:path";
import { consultarRuta, reservarAsientos, aHttp } from "./turnos-grpc";
import {RUTAS_REPORTE, type calcularReporteA} from "./reporte";

interface DatosReserva {
    ruta: string;
    cantidad: number;
    estudiante: string;
}

interface Reserva extends DatosReserva {
    id: string;
    restante: number;
    creadoEn: string;
}

const reservasPorClave = new Map<string, Reserva>();
const enProceso = new Map<string, DatosReserva>();

function mismosDatos(a: DatosReserva, b: DatosReserva): boolean {
    return a.ruta === b.ruta && a.cantidad === b.cantidad && a.estudiante === b.estudiante;
}

const PORT = Number(process.env.PORT ?? 3000);
const SISTEMA = "Transporte_Universitario";
const REPORTE_N = 25_000_000;
const app = express();
app.use(express.json());

app.get("/health", (_req: Request, res: Response) => {
    res.json({
        status: "ok",
        servicio: "transporte",
        sistema: SISTEMA,
        rev: "TGA-7"
    });
});
// EndPoint para consultar la información de una ruta específica
app.get("/rutas/:id", async (req: Request<{id: string}>, res: Response) => {
    try {
        const ruta = await consultarRuta(req.params.id);
        res.json(ruta);
    } catch (error) {
        const {status, cuerpo} = aHttp(error);
        res.status(status).json(cuerpo);
    }
});

app.post("/reservas", async (req: Request, res: Response) => {
    const {ruta, cantidad, estudiante} = req.body ?? {};
    if (typeof ruta !== "string" || !ruta.trim() || typeof estudiante !== "string" ||
        !Number.isInteger(cantidad) || cantidad <= 0) {
        res.status(400).json({error: "DATOS_INVALIDOS", motivo: "Se requieren ruta y estudiante como texto, y cantidad entera mayor que 0"});
        return;
    }

    const datos: DatosReserva = {ruta, cantidad, estudiante};
    const clave = req.get("Idempotency-Key")?.trim() || randomUUID();
    const anterior = reservasPorClave.get(clave);
    const pendiente = enProceso.get(clave);
    if ((anterior && !mismosDatos(anterior, datos)) || (pendiente && !mismosDatos(pendiente, datos))) {
        res.status(422).json({error: "CLAVE_REUTILIZADA", motivo: "La clave ya se usó con otros datos"});
        return;
    }
    if (anterior) {
        res.setHeader("Idempotent-Replayed", "true");
        res.status(201).json(anterior);
        return;
    }
    if (pendiente) {
        res.status(409).json({error: "CLAVE_EN_CURSO", motivo: "Ya hay una reserva en proceso con esta clave"});
        return;
    }

    if (!/^[0-9]{9}$/.test(estudiante)) {
        res.status(422).json({error: "REGLA_NEGOCIO", motivo: "El código del estudiante debe tener exactamente 9 dígitos"});
        return;
    }

    enProceso.set(clave, datos);
    try {
        const respuesta = await reservarAsientos({...datos, clave});
        const reserva: Reserva = {
            id: randomUUID(),
            ...datos,
            restante: respuesta.restante,
            creadoEn: new Date().toISOString()
        };
        reservasPorClave.set(clave, reserva);
        res.status(201).json(reserva);
    } catch (error) {
        const {status, cuerpo} = aHttp(error);
        res.status(status).json(cuerpo);
    } finally {
        enProceso.delete(clave);
    }
});

function calcularEnWorker(n: number): Promise<ReturnType<typeof calcularReporteA>> {
    return new Promise((resolve, reject) => {
        const archivo = path.join(__dirname, "worker-reporte.js");
        const worker = new Worker(archivo, {
            workerData: {nombreSistema: SISTEMA, n, rutas: RUTAS_REPORTE}
        });
        let respondio = false;
        worker.once("message", (resultado: ReturnType<typeof calcularReporteA>) => {
            respondio = true;
            resolve(resultado);
        });
        worker.once("error", reject);
        worker.once("exit", (codigo) => {
            if (!respondio) reject(new Error(`El worker terminó sin resultado (código ${codigo})`));
        });
    });
}

app.get("/reporte", async (req: Request, res: Response) => {
    const valor = req.query.n;
    const n = valor === undefined ? REPORTE_N : typeof valor === "string" ? Number(valor) : NaN;
    if (!Number.isSafeInteger(n) || n <= 0) {
        res.status(400).json({error: "DATOS_INVALIDOS", motivo: "n debe ser un entero mayor que 0"});
        return;
    }

    const inicio = performance.now();
    try {
        const resultado = await calcularEnWorker(n);
        const duracionMs = Math.round(performance.now() - inicio);
        res.json({...resultado, duracionMs});
    } catch (error) {
        res.status(500).json({error: "ERROR_INTERNO", motivo: "No se pudo calcular el reporte"});
    }
});

const erroresJson: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof SyntaxError && "body" in error) {
        res.status(400).json({error: "DATOS_INVALIDOS", motivo: "El cuerpo debe ser un JSON válido"});
        return;
    }
    next(error);
};
app.use(erroresJson);

app.listen(PORT, () => {
    console.log(`Servicio de transporte escuchando en el puerto ${PORT}`);
});
