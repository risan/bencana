import { regionJson } from '../../../lib/api.js';
import { regions } from '../../../lib/data.js';

export const getStaticPaths = () => regions.map((region) => ({ params: { code: region.code }, props: { region } }));

export const GET = ({ props }) => Response.json(regionJson(props.region));
