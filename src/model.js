import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const bookSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  author: { type: String, required: true, trim: true },
  genre: { type: String, trim: true },
  description: { type: String, trim: true },
  price: { type: Number, required: true, min: 0 },
  copies: { type: Number, required: true, min: 0, default: 1 },
  isbn: { 
    type: String, 
    trim: true
  },
  imageUrl: { type: String, trim: true }  // Store full image URL
}, { 
  timestamps: true 
});

// Create partial unique index - only enforces uniqueness for non-empty ISBN
// Using partialFilterExpression to exclude null and empty string values
bookSchema.index(
  { isbn: 1 }, 
  { 
    unique: true, 
    partialFilterExpression: { 
      isbn: { $exists: true, $type: 'string', $gt: '' } 
    } 
  }
);

// Normalize empty ISBN to null before saving
bookSchema.pre('save', function(next) {
  if (this.isbn === '') {
    this.isbn = null;
  }
  next();
});

const memberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, trim: true },
  password: { type: String, required: false, select: false }
}, { 
  timestamps: true 
});

// Hash password before saving
memberSchema.pre('save', async function(next) {
  // Only hash the password if it has been modified (or is new) and exists
  if (!this.isModified('password') || !this.password) return next();
  
  // Hash password with cost of 10
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

// Method to check password
memberSchema.methods.checkPassword = async function(candidatePassword) {
  // If password is not set, return false
  if (!this.password) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

const loanSchema = new mongoose.Schema({
  book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
  borrowedAt: { type: Date, default: Date.now },
  dueAt: { type: Date, required: true },
  returnedAt: { type: Date }
}, { 
  timestamps: true 
});

export const Book = mongoose.model('Book', bookSchema);
export const Member = mongoose.model('Member', memberSchema);
export const Loan = mongoose.model('Loan', loanSchema);
