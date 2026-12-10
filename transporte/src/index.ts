import express, {Request, Response} from "express";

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

app.listen(PORT, () => {
    console.log(`Servicio de transporte escuchando en el puerto ${PORT}`);
});
