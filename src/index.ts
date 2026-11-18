import express from 'express';
import alertRoutes from './routes/alerts.js';
import consumptionRoutes from './routes/consumption.js';
import flowRoutes from './routes/flow.js';
import { startMqtt } from './helpers/mqtt-client.js';

const app = express();

app.use(express.json());

app.use('/alerts', alertRoutes);
app.use('/flow', flowRoutes);
app.use('/consumption', consumptionRoutes);

startMqtt();

app.listen(3000, () => {
  console.log('Servidor iniciado en el puerto 3000');
});
