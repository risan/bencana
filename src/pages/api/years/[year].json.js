import { yearJson } from '../../../lib/api.js';
import { years } from '../../../lib/data.js';

export const getStaticPaths = () => years.map((year) => ({ params: { year: String(year) } }));

export const GET = ({ params }) => Response.json(yearJson(Number(params.year)));
