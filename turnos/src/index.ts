import express, {Request, Response} from "express";
import { iniciarGrpc } from "./grpc";

const PORT = Number(process.env.PORT??3001);

const RETARDO_MS= Number(process.env.RETARDO_MS??0);
const rutas = new Map<string, number>([
    ["RUTA-MANTA",40],
    ["RUTA-ROCAFUERTE",5],
    ["RUTA-JIPIJAPA",0],
    ["RUTA-PORTOVIEJO",30],
    ["RUTA-MONTECRISTI",20],
    ["RUTA-CHONE",15],
    ["RUTA-TOSAGUA",10],
    ["RUTA-SANTA-ANA",8]
]);

const esperar = (ms:number)=> new Promise<void>((r)=> setTimeout(r,ms));
const app =express();

app.get("/health",(_req: Request, res: Response) =>{
    res.json({status: "ok","Servicio":"turnos","sistema":"Transporte universitario"});
});


app.post("/turno/:ruta",async (req: Request<{ruta: string}>, res: Response) =>{
    const ruta = req.params.ruta;
    if(!rutas.has(ruta)){
        res.status(404).json({error: "Ruta no encontrada"});
        return;
    }
    await esperar(RETARDO_MS);
    const turno = rutas.get(ruta)??0;
    rutas.set(ruta,turno+1);
    res.json({ruta,turno});
});

app.get("/turno/:ruta",async (req: Request<{ruta: string}>, res: Response) =>{
    const ruta = req.params.ruta;
    if(!rutas.has(ruta)){
        res.status(404).json({error: "Ruta no encontrada"});
        return;
    }
    await esperar(RETARDO_MS);
    const disponible = rutas.get(ruta)??0;
    res.json({ruta,disponible});
});

app.listen(PORT,()=>{
    console.log(`Servicio de turnos escuchando en el puerto ${PORT}`);
});

iniciarGrpc(rutas, RETARDO_MS);
