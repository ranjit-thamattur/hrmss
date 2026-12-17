import { tenantEmployees, emptyWorkspace } from '../../tenantWorkspaceModel.js';
// Compatibility adapter: only records entered/imported into this workspace are returned.
export function hotelPeople(setup) {
  return tenantEmployees({ code: 'HV' }, setup, emptyWorkspace());
}
