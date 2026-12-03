(function () {
  function paginate(items, page, pageSize) {
    const list = Array.isArray(items) ? items : [];
    const size = Math.max(1, Number(pageSize) || 10);
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / size));
    const current = Math.min(totalPages, Math.max(1, Math.floor(Number(page) || 1)));
    const start = (current - 1) * size;

    return {
      items: list.slice(start, start + size),
      page: current,
      totalPages,
      total,
      start,
    };
  }

  function getPageItems(page, totalPages) {
    if (totalPages <= 7) {
      const all = [];
      for (let i = 1; i <= totalPages; i += 1) {
        all.push(i);
      }
      return all;
    }

    if (page <= 4) {
      return [1, 2, 3, 4, 5, '…', totalPages];
    }

    if (page >= totalPages - 3) {
      return [1, '…', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }

    return [1, '…', page - 1, page, page + 1, '…', totalPages];
  }

  function createButtonItem(label, disabled, active, onClick) {
    const li = document.createElement('li');
    li.className = 'page-item' + (disabled ? ' disabled' : '') + (active ? ' active' : '');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'page-link';
    btn.textContent = label;
    if (disabled) {
      btn.disabled = true;
    }
    if (active) {
      btn.setAttribute('aria-current', 'page');
    }
    if (!disabled && typeof onClick === 'function') {
      btn.addEventListener('click', onClick);
    }

    li.appendChild(btn);
    return li;
  }

  function renderPager(element, opts) {
    if (!element) return;

    const size = Math.max(1, Number(opts && opts.pageSize) || 10);
    const total = Math.max(0, Number(opts && opts.total) || 0);
    const totalPages = Math.max(1, Number(opts && opts.totalPages) || Math.ceil(total / size) || 1);
    const page = Math.min(totalPages, Math.max(1, Math.floor(Number(opts && opts.page) || 1)));
    const onChange = opts && typeof opts.onChange === 'function' ? opts.onChange : null;

    element.textContent = '';

    const wrapper = document.createElement('div');
    wrapper.className = 'd-flex flex-wrap justify-content-between align-items-center gap-2';

    const summary = document.createElement('div');
    summary.className = 'text-secondary small';
    if (total === 0) {
      summary.textContent = 'No results';
    } else {
      const from = (page - 1) * size + 1;
      const to = Math.min(total, page * size);
      summary.textContent = `Showing ${from}\u2013${to} of ${total}`;
    }

    const nav = document.createElement('nav');
    const navLabel = opts && opts.label ? String(opts.label) : 'Table pagination';
    nav.setAttribute('aria-label', navLabel);

    const ul = document.createElement('ul');
    ul.className = 'pagination pagination-sm mb-0';

    ul.appendChild(
      createButtonItem('Previous', page <= 1, false, function () {
        if (onChange) onChange(page - 1);
      })
    );

    const items = getPageItems(page, totalPages);
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item === '…') {
        const gap = document.createElement('li');
        gap.className = 'page-item disabled';
        const span = document.createElement('span');
        span.className = 'page-link';
        span.setAttribute('aria-hidden', 'true');
        span.textContent = '…';
        gap.appendChild(span);
        ul.appendChild(gap);
      } else {
        ul.appendChild(
          createButtonItem(String(item), false, item === page, function () {
            if (item !== page && onChange) onChange(item);
          })
        );
      }
    }

    ul.appendChild(
      createButtonItem('Next', page >= totalPages, false, function () {
        if (onChange) onChange(page + 1);
      })
    );

    nav.appendChild(ul);
    wrapper.appendChild(summary);
    wrapper.appendChild(nav);
    element.appendChild(wrapper);
  }

  window.paginate = paginate;
  window.renderPager = renderPager;
})();

