import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
import { demoHeaders } from '../../lib/demo-server.mjs';
import { getDemoRoutes } from '../../lib/writing';

// The files of the examples in Writing, as they are.
export const getStaticPaths = getDemoRoutes;

export const GET: APIRoute<{ path: string }> = ({ props }) => new Response(readFileSync(props.path), { headers: demoHeaders(props.path) });
