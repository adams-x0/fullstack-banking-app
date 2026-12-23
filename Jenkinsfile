pipeline {
    agent any

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
    }

    parameters {
        choice(name: 'S3_WEBSITE', choices: ['skip', 'preview', 'publish'],
            description: 'Optional static website only. Use frontend/Jenkinsfile for the private CloudFront site.')
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Check build tools') {
            steps {
                sh '''
                    java -version
                    node --version
                    npm --version
                    node -e 'if (process.versions.node.split(".")[0] !== "26") { console.error("Install Node.js 26 on the Jenkins agent and add it to PATH"); process.exit(1); }'
                '''
            }
        }

        stage('Test and package backend') {
            steps {
                // The Spring context tests require PostgreSQL. Use a dedicated
                // test database initialized with backend/database/schema.sql.
                withCredentials([
                    string(credentialsId: 'bank-ci-db-url', variable: 'DB_URL'),
                    usernamePassword(credentialsId: 'bank-ci-db-login',
                        usernameVariable: 'DB_USER', passwordVariable: 'DB_PASSWORD')
                ]) {
                    withEnv(['DB_SCHEMA=public']) {
                        dir('backend') {
                            // The wrapper is tracked without the executable bit.
                            sh 'sh ./mvnw -B -Dmaven.compiler.proc=full clean verify'
                            sh 'test -s target/banking-app-0.0.1-SNAPSHOT.jar'
                        }
                    }
                }
            }
            post {
                always {
                    junit testResults: 'backend/target/surefire-reports/TEST-*.xml', allowEmptyResults: true
                }
            }
        }

        stage('Test and build frontend') {
            steps {
                dir('frontend') {
                    sh 'npm ci'
                    sh 'npm run test:deploy'
                    sh 'npm test -- --watch=false'
                    sh 'npm run build'
                    sh 'test -s dist/banking-frontend/browser/index.html'
                }
            }
        }

        stage('Archive build outputs') {
            steps {
                archiveArtifacts artifacts: 'backend/target/banking-app-0.0.1-SNAPSHOT.jar,frontend/dist/banking-frontend/browser/**', fingerprint: true
            }
        }
        stage('Optional S3 website root') {
            when { expression { params.S3_WEBSITE in ['preview', 'publish'] } }
            steps {
                script {
                    def branch = env.BRANCH_NAME ?: env.GIT_BRANCH
                    if (!(branch in ['main', 'origin/main']) || env.CHANGE_ID) {
                        error('Website publishing requires a trusted main checkout.')
                    }
                    if (env.BANK_CLOUDFRONT_ID || env.BANK_FRONTEND_BUCKET) {
                        error('Use the dedicated frontend job for CloudFront deployments.')
                    }
                    if (!env.BANK_WEBSITE_REGION?.trim()) {
                        error('Set BANK_WEBSITE_REGION to the verified region of alex-jenkins.')
                    }
                    dir('frontend') {
                        withAWS(credentials: 'aws-credentials', region: env.BANK_WEBSITE_REGION) {
                            sh 'unset BANK_BUILD_DIR; bash deploy/frontend-deploy.sh website preview'
                        }
                        if (params.S3_WEBSITE == 'publish') {
                            input message: 'Approve replacing the listed root website keys in alex-jenkins? Check for artifact collisions first.'
                            withAWS(credentials: 'aws-credentials', region: env.BANK_WEBSITE_REGION) {
                                sh 'unset BANK_BUILD_DIR; bash deploy/frontend-deploy.sh website publish'
                            }
                        }
                    }
                }
            }
        }
    }
}
