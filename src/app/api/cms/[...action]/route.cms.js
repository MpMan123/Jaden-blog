export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export {
  handleCmsRequest as GET,
  handleCmsRequest as HEAD,
  handleCmsRequest as POST,
  handleCmsRequest as PUT,
  handleCmsRequest as DELETE,
  handleCmsRequest as PATCH,
  handleCmsRequest as OPTIONS,
} from '../../../../server/cms/handler.js';
