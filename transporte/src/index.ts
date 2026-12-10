import express, {Request, Response} from "express";
import { consultarRuta, aHttp } from "./turnos-grpc";

const PORT = Number(process.env.PORT ?? 3000);
const app = express();

app.get("/health", (_req: Request, res: Response) => {
    res.json({
        status: "ok",
        servicio: "transporte",
        sistema: "Transporte_Universitario",
        rev: "TGA-7"
    });
});

app.get("/rutas/:id", async (req: Request<{id: string}>, res: Response) => {
    try {
        const ruta = await consultarRuta(req.params.id);
        res.json(ruta);
    } catch (error) {
        const {status, cuerpo} = aHttp(error);
        res.status(status).json(cuerpo);
    }
});

app.listen(PORT, () => {
    console.log(`Servicio de transporte escuchando en el puerto ${PORT}`);
});
