pipeline {
    agent any

    tools {
        nodejs 'NodeJS26'
    }

    options {
        skipDefaultCheckout()
        skipStagesAfterUnstable()
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
    }

    parameters {
        booleanParam(name: 'PACKAGE_BACKEND', defaultValue: false,
            description: 'Build, smoke-test and archive the Linux image on a trusted Docker agent. No EC2 changes.')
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
                    javac -version
                    (cd backend && sh ./mvnw -v)
                    bash --version
                    node --version
                    npm --version
                    node -e 'if (process.versions.node.split(".")[0] !== "26") { console.error("Check the Jenkins NodeJS26 tool installation"); process.exit(1); }'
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

        stage('Package and verify backend image') {
            when { expression { params.PACKAGE_BACKEND } }
            steps {
                dir('backend') {
                    sh 'bash ci/package-image.sh'
                    archiveArtifacts artifacts: 'target/arcstone-bank-backend-*.tar', fingerprint: true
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
                    sh 'aws --version && command -v cmp'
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
