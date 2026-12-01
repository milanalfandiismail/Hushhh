/* Hushhh Minimal Offline Chart.js-compatible Canvas Line Renderer */
(function (global) {
  function Chart(ctx, config) {
    this.ctx = ctx && ctx.getContext ? ctx.getContext('2d') : ctx;
    this.config = config || { data: { labels: [], datasets: [] } };
    this.update();
  }
  Chart.prototype.update = function () {
    var c = this.ctx;
    if (!c || !c.canvas) return;
    var w = c.canvas.width || 400;
    var h = c.canvas.height || 160;
    c.clearRect(0, 0, w, h);
    var ds = (this.config.data && this.config.data.datasets && this.config.data.datasets[0]) || null;
    if (!ds || !ds.data || ds.data.length < 2) return;
    var vals = ds.data;
    var min = Math.min.apply(null, vals);
    var max = Math.max.apply(null, vals);
    var span = max - min || 1;
    c.beginPath();
    c.strokeStyle = ds.borderColor || '#1d4ed8';
    c.lineWidth = 2;
    vals.forEach(function (v, idx) {
      var x = (idx / (vals.length - 1)) * (w - 16) + 8;
      var y = h - 8 - ((v - min) / span) * (h - 16);
      if (idx === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.stroke();
  };
  Chart.prototype.destroy = function () {};
  global.Chart = Chart;
})(window);
