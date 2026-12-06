try {
  if (localStorage.getItem('hushhh_theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch (e) {}
