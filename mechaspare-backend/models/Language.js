const mongoose = require('mongoose');

const languageSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    maxlength: 5
  },
  name: {
    type: String,
    required: true
  },
  nativeName: {
    type: String,
    required: true
  },
  direction: {
    type: String,
    enum: ['ltr', 'rtl'],
    default: 'ltr'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isDefault: {
    type: Boolean,
    default: false
  },
  flag: String,
  currency: {
    code: String,
    symbol: String
  },
  dateFormat: String,
  timeFormat: String,
  numberFormat: String
}, {
  timestamps: true
});

const translationSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    index: true
  },
  language: {
    type: String,
    required: true,
    index: true
  },
  value: {
    type: String,
    required: true
  },
  context: String,
  category: {
    type: String,
    enum: ['ui', 'email', 'notification', 'error', 'validation', 'content'],
    default: 'ui'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastUpdated: {
    type: Date,
    default: Date.now()
  }
}, {
  timestamps: true
});

const localizedContentSchema = new mongoose.Schema({
  contentType: {
    type: String,
    enum: ['spare_part', 'service_type', 'category', 'brand', 'page_content'],
    required: true
  },
  contentId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  language: {
    type: String,
    required: true
  },
  fields: {
    type: Map,
    of: String
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
languageSchema.index({ code: 1 });
languageSchema.index({ isActive: 1 });
languageSchema.index({ isDefault: 1 });

translationSchema.index({ key: 1, language: 1 });
translationSchema.index({ category: 1 });
translationSchema.index({ language: 1 });

localizedContentSchema.index({ contentType: 1, contentId: 1, language: 1 });
localizedContentSchema.index({ language: 1 });

// Static method to get all active languages
languageSchema.statics.getActiveLanguages = function() {
  return this.find({ isActive: true }).sort({ name: 1 });
};

// Static method to get default language
languageSchema.statics.getDefaultLanguage = function() {
  return this.findOne({ isDefault: true, isActive: true });
};

// Static method to get translations for a language
translationSchema.statics.getTranslations = function(language, category = null) {
  const query = { language, isActive: true };
  if (category) {
    query.category = category;
  }
  
  return this.find(query).lean();
};

// Static method to get localized content
localizedContentSchema.statics.getLocalizedContent = function(contentType, contentId, language) {
  return this.findOne({
    contentType,
    contentId,
    language,
    isActive: true
  });
};

// Method to get translation value
translationSchema.methods.getValue = function() {
  return this.value;
};

// Method to update translation
translationSchema.methods.updateTranslation = function(newValue) {
  this.value = newValue;
  this.lastUpdated = new Date();
};

// Static method to bulk update translations
translationSchema.statics.bulkUpdateTranslations = function(updates) {
  const bulkOps = updates.map(update => ({
    updateOne: {
      filter: { key: update.key, language: update.language },
      update: { 
        $set: { 
          value: update.value,
          lastUpdated: new Date()
        }
      },
      upsert: true
    }
  }));
  
  return this.bulkWrite(bulkOps);
};

// Static method to export translations
translationSchema.statics.exportTranslations = function(language) {
  return this.find({ language, isActive: true })
    .select('key value category context')
    .lean();
};

// Static method to import translations
translationSchema.statics.importTranslations = function(language, translations) {
  const bulkOps = translations.map(translation => ({
    updateOne: {
      filter: { key: translation.key, language },
      update: {
        $set: {
          value: translation.value,
          category: translation.category || 'ui',
          context: translation.context,
          lastUpdated: new Date()
        }
      },
      upsert: true
    }
  }));
  
  return this.bulkWrite(bulkOps);
};

// Method to get localized field
localizedContentSchema.methods.getField = function(fieldName) {
  return this.fields.get(fieldName);
};

// Method to set localized field
localizedContentSchema.methods.setField = function(fieldName, value) {
  this.fields.set(fieldName, value);
};

// Static method to get all translations for content
localizedContentSchema.statics.getAllTranslations = function(contentType, contentId) {
  return this.find({
    contentType,
    contentId,
    isActive: true
  }).populate('language', 'code name');
};

// Static method to create or update localized content
localizedContentSchema.statics.createOrUpdate = function(contentType, contentId, language, fields) {
  return this.findOneAndUpdate(
    { contentType, contentId, language },
    { fields, isActive: true },
    { upsert: true, returnDocument: 'after' }
  );
};

module.exports = {
  Language: mongoose.model('Language', languageSchema),
  Translation: mongoose.model('Translation', translationSchema),
  LocalizedContent: mongoose.model('LocalizedContent', localizedContentSchema)
};

