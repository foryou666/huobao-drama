App({
  globalData: {
    mode: 'self',
    answers: {},
    script: null,
    taskId: null,
    profile: null
  },

  onLaunch() {
    const app = this
    const api = require('./utils/api.js')
    api.getProfile().then(function (profile) {
      app.globalData.profile = profile
    }).catch(function () {})
  },

  resetInterview: function (mode) {
    this.globalData.mode = mode || 'self'
    this.globalData.answers = {}
    this.globalData.script = null
    this.globalData.taskId = null
  }
})
