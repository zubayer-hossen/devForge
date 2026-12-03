import { Router } from 'express';
import * as c from '../controllers/library.controller.js';
import { validate } from '../middlewares/validate.js';
import { authenticate, requireApproved } from '../middlewares/auth.js';
import { resourcesQuery, memberAnnouncementsQuery, videoNoteSchema, resourceIdParam, resourceNoteParams } from '../validators/library.validator.js';

// অনুমোদিত সদস্যদের জন্য (পড়ার অ্যাক্সেস)
export const resourcesRouter = Router();
resourcesRouter.use(authenticate, requireApproved);
resourcesRouter.get('/', validate(resourcesQuery, 'query'), c.resourceList);
resourcesRouter.get('/meta', c.resourceMeta);
resourcesRouter.get('/:id/content', validate(resourceIdParam, 'params'), c.resourceContent);
resourcesRouter.get('/:id/notes', validate(resourceIdParam, 'params'), c.notesList);
resourcesRouter.post('/:id/notes', validate(resourceIdParam, 'params'), validate(videoNoteSchema), c.noteCreate);
resourcesRouter.delete('/:id/notes/:noteId', validate(resourceNoteParams, 'params'), c.noteDelete);

export const announcementsRouter = Router();
announcementsRouter.use(authenticate, requireApproved);
announcementsRouter.get('/', validate(memberAnnouncementsQuery, 'query'), c.annMemberList);
