// scripts/core/sanitizer.js
const Sanitizer = {
  escapeHTML: (str) => {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },
  sanitize: (input, type = 'text') => {
    if (!input) return '';
    if (type === 'number') return parseFloat(input) || 0;
    if (type === 'name' || type === 'text') {
      const div = document.createElement('div');
      div.textContent = input;
      return div.innerHTML;
    }
    return input;
  },
  sanitizeName: (name) => {
    if (!name) return '';
    return name.replace(/[<>"']/g, '');
  },
  sanitizePhone: (phone) => {
    if (!phone) return '';
    return phone.replace(/[^\d+\-()]/g, '');
  }
};