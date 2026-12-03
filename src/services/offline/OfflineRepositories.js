import { getIstDateKey } from '../../utils/istTime.js';
import { AttachmentQueue } from './AttachmentQueue.js';
import { ConflictResolver } from './ConflictResolver.js';
import { LocalDatabase } from './LocalDatabase.js';
import { createEntityId, createOperationId, OPS } from './OperationRegistry.js';
import { SyncEngine } from './SyncEngine.js';

export const LoveNotesRepo = {
  async list() {
    const rows = await LocalDatabase.getAll('loveNotes', { orderBy: 'createdAt', desc: true });
    return rows.filter((n) => !n.deletedAt);
  },

  async create({ author, title = '', body }) {
    const clean = String(body || '').trim();
    if (!clean) throw new Error('Note body required');
    const now = Date.now();
    const note = {
      id: createEntityId('n'),
      author,
      title: String(title || '').trim(),
      body: clean,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'LOCAL_PENDING'
    };
    await SyncEngine.executeLocalFirst(
      { type: OPS.LOVE_NOTE_CREATE, entityType: 'loveNote', entityId: note.id, payload: note },
      () => LocalDatabase.put('loveNotes', note)
    );
    return note;
  },

  async update({ id, body, title, fallbackNote = null }) {
    const existing = (await LocalDatabase.get('loveNotes', id)) || (fallbackNote ? { ...fallbackNote, id } : null);
    if (!existing) throw new Error('Note not found');
    const clean = String(body || '').trim();
    if (!clean) throw new Error('Note body required');
    const now = Math.max(Date.now(), Number(existing.updatedAt || 0) + 1);
    const updated = {
      ...existing,
      body: clean,
      title: typeof title === 'string' ? title.trim() : existing.title || '',
      version: Number(existing.version || 1) + 1,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'LOCAL_PENDING'
    };
    await SyncEngine.executeLocalFirst(
      { type: OPS.LOVE_NOTE_UPDATE, entityType: 'loveNote', entityId: id, payload: updated },
      () => LocalDatabase.put('loveNotes', updated)
    );
    return updated;
  },

  async remove(id) {
    const existing = await LocalDatabase.get('loveNotes', id);
    const tombstone = {
      ...(existing || { id, author: 'anuj', body: '' }),
      id,
      deletedAt: Date.now(),
      updatedAt: Date.now(),
      syncStatus: 'LOCAL_PENDING'
    };
    await SyncEngine.executeLocalFirst(
      { type: OPS.LOVE_NOTE_DELETE, entityType: 'loveNote', entityId: id, payload: { id } },
      () => LocalDatabase.put('loveNotes', tombstone)
    );
    return tombstone;
  },

  async reconcileRemote(remoteNotes = []) {
    for (const remote of remoteNotes) {
      const local = await LocalDatabase.get('loveNotes', remote.id);
      const { resolved } = await ConflictResolver.resolveLoveNote(local, { ...remote, syncStatus: 'SYNCED' });
      await LocalDatabase.put('loveNotes', resolved);
    }
  }
};

export const BucketRepo = {
  async list() {
    const rows = await LocalDatabase.getAll('bucketLists', { orderBy: 'createdAt', desc: true });
    return rows.filter((b) => !b.deletedAt);
  },

  async create({ title, addedBy = 'anuj', category = 'dream' }) {
    const clean = String(title || '').trim();
    if (!clean) throw new Error('Bucket title required');
    const now = Date.now();
    const item = {
      id: createEntityId('b'),
      title: clean,
      addedBy,
      category,
      done: false,
      createdAt: now,
      updatedAt: now,
      titleUpdatedAt: now,
      doneUpdatedAt: now,
      categoryUpdatedAt: now,
      deletedAt: null,
      syncStatus: 'LOCAL_PENDING'
    };
    await SyncEngine.executeLocalFirst(
      { type: OPS.BUCKET_CREATE, entityType: 'bucketList', entityId: item.id, payload: item },
      () => LocalDatabase.put('bucketLists', item)
    );
    return item;
  },

  async updateFields(id, patch = {}, fallbackItem = null) {
    const existing = (await LocalDatabase.get('bucketLists', id)) || (fallbackItem ? { ...fallbackItem, id } : null);
    if (!existing) throw new Error('Bucket item not found');
    const now = Math.max(Date.now(), Number(existing.updatedAt || 0) + 1);
    const next = {
      ...existing,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'LOCAL_PENDING'
    };
    if (typeof patch.title === 'string' && patch.title.trim()) {
      next.title = patch.title.trim();
      next.titleUpdatedAt = now;
    }
    if (typeof patch.done === 'boolean') {
      next.done = patch.done;
      next.doneUpdatedAt = now;
    }
    if (typeof patch.category === 'string') {
      next.category = patch.category;
      next.categoryUpdatedAt = now;
    }
    await SyncEngine.executeLocalFirst(
      { type: OPS.BUCKET_UPDATE, entityType: 'bucketList', entityId: id, payload: next },
      () => LocalDatabase.put('bucketLists', next)
    );
    return next;
  },

  async remove(id) {
    const existing = await LocalDatabase.get('bucketLists', id);
    const tombstone = {
      ...(existing || { id, title: '' }),
      id,
      deletedAt: Date.now(),
      updatedAt: Date.now(),
      syncStatus: 'LOCAL_PENDING'
    };
    await SyncEngine.executeLocalFirst(
      { type: OPS.BUCKET_DELETE, entityType: 'bucketList', entityId: id, payload: { id } },
      () => LocalDatabase.put('bucketLists', tombstone)
    );
    return tombstone;
  },

  async reconcileRemote(remoteItems = []) {
    for (const remote of remoteItems) {
      const local = await LocalDatabase.get('bucketLists', remote.id);
      const { resolved } = await ConflictResolver.resolveBucketItem(local, { ...remote, syncStatus: 'SYNCED' });
      await LocalDatabase.put('bucketLists', resolved);
    }
  }
};

export const MoodsRepo = {
  async updateMood(partnerId, mood) {
    const record = {
      partnerId,
      mood,
      updatedAt: Date.now(),
      syncStatus: 'LOCAL_PENDING'
    };
    await SyncEngine.executeLocalFirst(
      { type: OPS.MOOD_UPDATE, entityType: 'mood', entityId: partnerId, payload: record },
      () => LocalDatabase.put('moods', record)
    );
    return record;
  },

  async reconcileRemote(moodsMap = {}) {
    for (const partnerId of ['anuj', 'anvesha']) {
      if (!moodsMap[partnerId]) continue;
      const local = await LocalDatabase.get('moods', partnerId);
      const { resolved } = ConflictResolver.resolveMood(local, {
        partnerId,
        mood: moodsMap[partnerId],
        updatedAt: Date.now(),
        syncStatus: 'SYNCED'
      });
      await LocalDatabase.put('moods', resolved);
    }
  }
};

export const CheckinsRepo = {
  async listByDate(dateKey) {
    return LocalDatabase.query('checkins', { where: { dateKey } });
  },

  async submit({ dateKey, slot, who, localDataUrl, note = '', remoteUrl = null, cloudinaryPublicId = null, alreadySynced = false }) {
    const now = Date.now();
    const authorIstDay = getIstDateKey(now);
    const targetDay = dateKey || authorIstDay;
    const id = `${targetDay}_${slot}_${who}`;

    const existing = await LocalDatabase.get('checkins', id);
    if (existing?.imageUrl && existing?.syncStatus === 'SYNCED') {
      return existing;
    }

    let attachmentId = null;
    let uploadOp = null;
    if (!remoteUrl && localDataUrl) {
      const attachment = await AttachmentQueue.saveLocalAttachment({
        localDataUrl,
        entityType: 'checkin',
        entityId: id,
        ownerId: who
      });
      attachmentId = attachment.attachmentId;
      uploadOp = await SyncEngine.executeLocalFirst({
        type: OPS.ATTACHMENT_UPLOAD,
        entityType: 'attachment',
        entityId: attachment.attachmentId,
        payload: { attachmentId: attachment.attachmentId }
      });
    }

    const record = {
      id,
      dateKey: targetDay,
      slot,
      who,
      imageUrl: remoteUrl || localDataUrl,
      attachmentId,
      cloudinaryPublicId: cloudinaryPublicId || null,
      note: String(note || '').trim(),
      clientCreatedAt: now,
      at: now,
      authorIstDay,
      syncStatus: alreadySynced ? 'SYNCED' : 'LOCAL_PENDING'
    };

    if (alreadySynced) {
      await LocalDatabase.put('checkins', record);
      return record;
    }

    await SyncEngine.executeLocalFirst(
      {
        type: OPS.CHECKIN_SUBMIT,
        entityType: 'checkin',
        entityId: id,
        payload: record,
        dependsOn: uploadOp?.opId || null
      },
      () => LocalDatabase.put('checkins', record)
    );

    return record;
  }
};

export const MemoriesRepo = {
  async list() {
    const rows = await LocalDatabase.getAll('memories', { orderBy: 'createdAt' });
    return rows.filter((m) => !m.deletedAt);
  },

  async create({
    id = createEntityId('mem'),
    label,
    caption = '',
    uploadedBy = 'anuj',
    localDataUrl,
    focal,
    remoteUrl = null,
    cloudinaryPublicId = null,
    alreadySynced = false
  }) {
    const now = Date.now();
    let attachmentId = null;
    let uploadOp = null;

    if (!remoteUrl && localDataUrl) {
      const attachment = await AttachmentQueue.saveLocalAttachment({
        localDataUrl,
        entityType: 'memory',
        entityId: id,
        ownerId: uploadedBy
      });
      attachmentId = attachment.attachmentId;
      uploadOp = await SyncEngine.executeLocalFirst({
        type: OPS.ATTACHMENT_UPLOAD,
        entityType: 'attachment',
        entityId: attachment.attachmentId,
        payload: { attachmentId: attachment.attachmentId }
      });
    }

    const record = {
      id,
      label: String(label || 'Saved moment').trim(),
      caption: String(caption || '').trim(),
      uploadedBy,
      liked: false,
      src: remoteUrl || localDataUrl,
      attachmentId,
      cloudinaryPublicId: cloudinaryPublicId || null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      focal: focal || { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 },
      syncStatus: alreadySynced ? 'SYNCED' : 'LOCAL_PENDING'
    };

    if (alreadySynced) {
      await LocalDatabase.put('memories', record);
      return record;
    }

    await SyncEngine.executeLocalFirst(
      {
        opId: createOperationId(),
        type: OPS.MEMORY_CREATE,
        entityType: 'memory',
        entityId: id,
        payload: { ...record, imageUrl: remoteUrl || localDataUrl },
        dependsOn: uploadOp?.opId || null
      },
      () => LocalDatabase.put('memories', record)
    );

    return record;
  },

  async remove(id) {
    const existing = await LocalDatabase.get('memories', id);
    const tombstone = {
      ...(existing || { id }),
      id,
      deletedAt: Date.now(),
      updatedAt: Date.now(),
      syncStatus: 'LOCAL_PENDING'
    };
    await SyncEngine.executeLocalFirst(
      {
        type: OPS.MEMORY_DELETE,
        entityType: 'memory',
        entityId: id,
        payload: { id, attachmentId: existing?.attachmentId || null }
      },
      () => LocalDatabase.put('memories', tombstone)
    );
    return tombstone;
  }
};

export const StudyRepo = {
  async getByRole(role = 'anuj') {
    const cleanRole = role === 'anvesha' ? 'anvesha' : 'anuj';
    const rec = await LocalDatabase.get('studyData', `study_${cleanRole}`);
    return rec?.data || null;
  },

  async saveByRole(role = 'anuj', data) {
    const cleanRole = role === 'anvesha' ? 'anvesha' : 'anuj';
    const record = {
      key: `study_${cleanRole}`,
      role: cleanRole,
      data,
      updatedAt: Date.now(),
      syncStatus: 'SYNCED'
    };
    await LocalDatabase.put('studyData', record);
    return record;
  },

  async queueProgressSync(role = 'anuj', summary = {}) {
    const cleanRole = role === 'anvesha' ? 'anvesha' : 'anuj';
    return SyncEngine.executeLocalFirst({
      type: OPS.STUDY_PROGRESS_SYNC,
      entityType: 'studyProgress',
      entityId: `study_progress_${cleanRole}`,
      payload: { role: cleanRole, summary }
    });
  }
};
