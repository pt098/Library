import { Router } from 'express';
import { Member, Loan } from '../src/model.js';
import { validate, schemas, requireAuth } from '../src/utils.js';

const r = Router();

r.post('/', requireAuth, validate(schemas.member), async (req, res, next) => {
  try { const m = await Member.create(req.body); res.status(201).json(m); }
  catch (e) { next(e); }
});

r.get('/', async (req, res, next) => {
  try { const ms = await Member.find(); res.json(ms); }
  catch (e) { next(e); }
});

r.patch('/:id', requireAuth, validate(schemas.member), async (req, res, next) => {
  try {
    const m = await Member.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!m) throw Object.assign(new Error('Member not found'), { status: 404 });
    res.json(m);
  } catch (e) { next(e); }
});

r.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const member = await Member.findById(req.params.id);
    if (!member) throw Object.assign(new Error('Member not found'), { status: 404 });
    
    // Check if member has any active (unreturned) loans
    const activeLoans = await Loan.find({ 
      member: req.params.id, 
      returnedAt: { $exists: false } 
    });
    
    if (activeLoans.length > 0) {
      throw Object.assign(
        new Error(`Cannot delete member with ${activeLoans.length} active loan(s). Please return all books first.`), 
        { status: 400 }
      );
    }
    
    await Member.findByIdAndDelete(req.params.id);
    res.status(204).end();
  } catch (e) { next(e); }
});

export default r;
